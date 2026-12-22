import type { Acervo } from '@rag/banco';
import type { Agente } from './agente.ts';

/**
 * Atende uma pergunta por vez, sempre com a parte da web vazia. Sem isto, uma página coletada por outra pergunta entraria
 * no contexto, o pedido ao modelo mudaria e a gravação não seria encontrada. A gravação, a demonstração e a avaliação usam.
 */
export function umaPorVez(agente: Agente, acervo: Pick<Acervo, 'esvaziarWeb'>): Agente {
  let ultima = Promise.resolve();
  return {
    async *perguntar(pergunta) {
      const anterior = ultima;
      const { promise, resolve } = Promise.withResolvers<void>();
      ultima = promise;
      await anterior;
      try {
        await acervo.esvaziarWeb();
        yield* agente.perguntar(pergunta);
      } finally {
        resolve();
      }
    },
  };
}
