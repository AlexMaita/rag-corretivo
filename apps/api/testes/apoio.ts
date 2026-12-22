import type { Agente } from '@rag/agente';
import type { Evento, Fonte } from '@rag/contratos';
import { criarMetricas } from '../src/metricas.ts';
import { observar } from '../src/observar.ts';
import { Orcamento } from '../src/orcamento.ts';
import { criarServidor, type Partes } from '../src/servidor.ts';

const SEM_USO = { entrada: 0, saida: 0 };
const fonte: Fonte = {
  tipo: 'edital', numero: 1, titulo: 'Pregão 49/2026 de Araruna (lixeiras duplas)', endereco: 'https://pncp.gov.br/app/editais/1/2026/139', texto: 'Garantia de 12 meses.',
  edital: 'araruna-49-2026', pagina: 32, secao: '9. DAS OBRIGAÇÕES', inicio: 0, fim: 21, publicadoEm: '2026-12-01',
};

export const PERCURSO: Evento[] = [
  { etapa: 'triar', volta: 0, ms: 1, tokens: SEM_USO, conselho: false, edital: 'araruna-49-2026', foraDoCorpus: null },
  { etapa: 'recuperar', volta: 1, ms: 40, tokens: SEM_USO, achados: [{ fonte, semelhanca: 0.8 }] },
  { etapa: 'avaliar', volta: 1, ms: 900, tokens: { entrada: 1000, saida: 50 }, basta: true, motivo: 'O prazo está no trecho 1.', procurar: [], regra: null },
  { etapa: 'responder', volta: 1, ms: 1200, tokens: { entrada: 1200, saida: 60 }, frases: [{ texto: 'A garantia é de 12 meses.', fontes: [1] }] },
  {
    etapa: 'conferir', volta: 1, ms: 1, tokens: SEM_USO,
    resposta: {
      desfecho: 'respondida', frases: [{ texto: 'A garantia é de 12 meses.', fontes: [1] }], retidas: [], fontes: [fonte], avisos: [],
      referencias: [{ numeros: [1], titulo: fonte.titulo, detalhe: 'página 32, publicado em 01/12/2026', endereco: fonte.endereco }],
    },
  },
];

export function agenteFalso(eventos: (Evento | Error)[] = PERCURSO): Agente & { perguntas: string[] } {
  const perguntas: string[] = [];
  return {
    perguntas,
    async *perguntar(pergunta) {
      perguntas.push(pergunta);
      for (const evento of eventos) {
        if (evento instanceof Error) throw evento;
        yield evento;
      }
    },
  };
}

export async function subir({ agente = agenteFalso(), orcamentoDiario = 0, ...outras }: Partial<Partes> & { orcamentoDiario?: number } = {}) {
  const metricas = criarMetricas();
  const acervo = { conferir: async () => {}, lerPagina: async (_: string, numero: number) => (numero === 32 ? 'Texto da página 32' : null) } as unknown as Partes['acervo'];
  return criarServidor({
    acervo,
    editais: [],
    situacao: { modo: 'demonstracao', modelo: 'falso', banco: 'PGlite', gravadoEm: '2026-12-22T12:00:00.000Z' },
    agente: observar(agente, { metricas, orcamento: new Orcamento(orcamentoDiario), rastreio: null }),
    metricas,
    exemplos: [],
    avaliacao: null,
    limitePorMinuto: 20,
    pausaMaximaMs: 0,
    tela: null,
    ...outras,
  });
}

export function pedir(pergunta: string, headers: Record<string, string> = {}) {
  return { method: 'POST' as const, url: '/api/perguntas', headers: { host: '127.0.0.1:4221', ...headers }, payload: { pergunta } };
}
