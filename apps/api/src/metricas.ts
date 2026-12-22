import { calcularCusto } from '@rag/agente';
import { Desfecho, type Evento } from '@rag/contratos';
import { Counter, Histogram, Registry } from 'prom-client';

/** Métricas no formato do Prometheus. Cada servidor tem o seu registro, para os testes não dividirem contadores. */
export function criarMetricas() {
  const registro = new Registry();
  const registers = [registro];
  const etapas = new Histogram({ name: 'rag_etapa_segundos', help: 'Duração de cada etapa do grafo', labelNames: ['etapa'], buckets: [0.01, 0.1, 0.5, 1, 2, 5, 10, 20, 40, 80], registers });
  const tokens = new Counter({ name: 'rag_tokens_total', help: 'Tokens informados pelo modelo', labelNames: ['etapa', 'tipo'], registers });
  const custo = new Counter({ name: 'rag_custo_ilustrativo_dolares_total', help: 'Custo pela tabela ilustrativa de custo.ts', labelNames: ['etapa'], registers });
  const respostas = new Counter({ name: 'rag_respostas_total', help: 'Respostas por desfecho', labelNames: ['desfecho'], registers });
  const buscas = new Counter({ name: 'rag_buscas_na_web_total', help: 'Buscas na web, com ou sem falha', labelNames: ['resultado'], registers });
  const pedidos = new Histogram({ name: 'http_pedido_segundos', help: 'Duração dos pedidos HTTP', labelNames: ['metodo', 'rota', 'status'], buckets: [0.01, 0.05, 0.1, 0.5, 1, 5, 20, 60, 180], registers });

  // O Prometheus só mede aumento a partir de um valor anterior. Sem o zero na partida, a primeira leva de 429 não contaria.
  pedidos.zero({ metodo: 'POST', rota: '/api/perguntas', status: 429 });
  for (const desfecho of Desfecho.options) respostas.inc({ desfecho }, 0);
  for (const resultado of ['sucesso', 'falha']) buscas.inc({ resultado }, 0);
  for (const etapa of ['avaliar', 'responder']) {
    custo.inc({ etapa }, 0);
    for (const tipo of ['entrada', 'saida']) tokens.inc({ etapa, tipo }, 0);
  }

  return {
    registro,
    anotarEvento(evento: Evento): void {
      const { etapa } = evento;
      etapas.observe({ etapa }, evento.ms / 1000);
      if (evento.tokens.entrada > 0) {
        tokens.inc({ etapa, tipo: 'entrada' }, evento.tokens.entrada);
        tokens.inc({ etapa, tipo: 'saida' }, evento.tokens.saida);
        custo.inc({ etapa }, calcularCusto(evento.tokens));
      }
      if (etapa === 'buscar-na-web') buscas.inc({ resultado: evento.falhas.length > 0 ? 'falha' : 'sucesso' });
      if (etapa === 'conferir') respostas.inc({ desfecho: evento.resposta.desfecho });
    },
    anotarPedido(metodo: string, rota: string, status: number, ms: number): void {
      pedidos.observe({ metodo, rota, status }, ms / 1000);
    },
  };
}

export type Metricas = ReturnType<typeof criarMetricas>;
