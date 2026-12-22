import type { Acervo } from '@rag/banco';
import type { Edital, Evento } from '@rag/contratos';
import { type Canal, criarModelo, type Servico } from '@rag/modelo';
import { montarGrafo } from './grafo.ts';
import type { Provedor } from './web/provedor.ts';
import { Disjuntor } from './web/resiliencia.ts';

export interface Agente {
  /** Percorre o grafo e devolve um evento a cada etapa concluída. O último é sempre o de conferir. */
  perguntar(pergunta: string): AsyncGenerator<Evento>;
}

interface Ligacoes {
  acervo: Acervo;
  editais: Edital[];
  servico: Servico;
  abrirCanal: () => Canal;
  criarProvedor: (canal: Canal) => Provedor;
}

/** O disjuntor vale para todas as perguntas. O resto é montado de novo a cada uma. */
export function criarAgente({ acervo, editais, servico, abrirCanal, criarProvedor }: Ligacoes): Agente {
  const disjuntor = new Disjuntor();
  return {
    async *perguntar(pergunta) {
      const canal = abrirCanal();
      const grafo = montarGrafo({ acervo, editais, modelo: criarModelo(servico, canal.buscar), provedor: criarProvedor(canal), disjuntor, canal });
      for await (const parte of await grafo.stream({ pergunta }, { streamMode: 'updates' })) {
        for (const { evento } of Object.values(parte)) yield evento as Evento;
      }
    },
  };
}
