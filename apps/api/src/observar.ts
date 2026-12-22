import type { Agente } from '@rag/agente';
import type { Metricas } from './metricas.ts';
import type { Orcamento } from './orcamento.ts';
import type { Passo, Rastreio } from './rastreio.ts';

/** Mede o agente por fora. HTTP e MCP usam o agente já embrulhado, então os dois entram na mesma conta. */
export function observar(agente: Agente, { metricas, orcamento, rastreio }: { metricas: Metricas; orcamento: Orcamento; rastreio: Rastreio | null }): Agente {
  return {
    async *perguntar(pergunta) {
      orcamento.exigir();
      const passos: Passo[] = [];
      for await (const evento of agente.perguntar(pergunta)) {
        metricas.anotarEvento(evento);
        orcamento.gastar(evento.tokens);
        passos.push({ evento, fim: Date.now() });
        yield evento;
      }
      void rastreio?.enviar(pergunta, passos);
    },
  };
}
