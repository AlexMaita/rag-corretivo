import type { Achado, TrechoDaWeb } from '@rag/banco';
import type { Edital, Evento, Frase, Resposta } from '@rag/contratos';
import type { Canal, Modelo } from '@rag/modelo';
import { montarGrafo } from '../src/grafo.ts';
import type { Pagina, Provedor } from '../src/web/provedor.ts';
import { Disjuntor } from '../src/web/resiliencia.ts';

export const HOJE = new Date('2026-12-22T12:00:00Z');

export const EDITAIS: Edital[] = [
  { id: 'araruna-49-2026', municipio: 'Araruna', pregao: '49/2026', assunto: 'lixeiras duplas', publicadoEm: '2026-12-01', endereco: 'https://pncp.gov.br/app/editais/1/2026/139', paginas: 38 },
  { id: 'sao-tome-60-2026', municipio: 'São Tomé', pregao: '60/2026', assunto: 'materiais escolares', publicadoEm: '2026-12-01', endereco: 'https://pncp.gov.br/app/editais/2/2026/103', paginas: 55 },
];

export function trechoDeEdital(texto: string, outros: Partial<Extract<Achado, { tipo: 'edital' }>> = {}): Achado {
  return {
    tipo: 'edital', id: 'araruna-49-2026-p4-1', texto, endereco: EDITAIS[0]!.endereco, semelhanca: 0.8, edital: 'araruna-49-2026', municipio: 'Araruna',
    pregao: '49/2026', assunto: 'lixeiras duplas', publicadoEm: '2026-12-01', pagina: 4, secao: '1. DO OBJETO', inicio: 0, fim: texto.length, ...outros,
  };
}

/** Acervo em memória. O que vem da web entra na busca seguinte, como no banco. */
export function acervoFalso(deEdital: Achado[]) {
  const daWeb: TrechoDaWeb[] = [];
  return {
    daWeb,
    async buscar(): Promise<Achado[]> {
      return [...deEdital, ...daWeb.map((trecho) => ({ tipo: 'web' as const, semelhanca: 0.7, ...trecho }))];
    },
    async guardarDaWeb(trechos: TrechoDaWeb[]) {
      daWeb.push(...trechos);
    },
  };
}

type Avaliacao = { analise: string; basta: boolean; procurar: string[] };
type Redacao = Frase[];

/** Modelo que devolve respostas combinadas, uma por chamada. Repete a última quando acabam. */
export function modeloFalso({ avaliacoes, redacao }: { avaliacoes: (Avaliacao | null)[]; redacao: Redacao | null }) {
  const chamadas: string[] = [];
  const modelo: Modelo = {
    nome: 'falso',
    async perguntar({ esquema, mensagens }) {
      const avaliando = mensagens[0]!.content.includes('bastam');
      chamadas.push(avaliando ? 'avaliar' : 'responder');
      const vez = chamadas.filter((chamada) => chamada === 'avaliar').length - 1;
      const valor = avaliando
        ? avaliacoes[Math.min(vez, avaliacoes.length - 1)]
        : redacao && { encontrado: 'trecho copiado', frases: redacao.map(({ texto, fontes }) => ({ afirmacao: texto, fontes })) };
      return { valor: valor ? esquema.parse(valor) as never : null, tokens: { entrada: 100, saida: 10 } };
    },
    vetorizar: async (textos) => textos.map(() => [1, 0]),
  };
  return { modelo, chamadas };
}

export function provedorFalso(paginas: Pagina[] | Error) {
  const termos: string[] = [];
  const provedor: Provedor = {
    nome: 'falso',
    async buscar(termo) {
      termos.push(termo);
      if (paginas instanceof Error) throw paginas;
      return paginas;
    },
  };
  return { provedor, termos };
}

const canal: Canal = { buscar: () => Promise.reject(new Error('sem rede nos testes')), cronometro: () => 0, agora: () => HOJE };

interface Cenario {
  pergunta: string;
  achados?: Achado[];
  avaliacoes?: (Avaliacao | null)[];
  redacao?: Redacao | null;
  paginas?: Pagina[] | Error;
}

/** Roda o grafo de verdade com modelo, banco e web de mentira. */
export async function percorrer({ pergunta, achados = [], avaliacoes = [{ analise: '', basta: true, procurar: [] }], redacao = null, paginas = [] }: Cenario) {
  const { modelo, chamadas } = modeloFalso({ avaliacoes, redacao });
  const { provedor, termos } = provedorFalso(paginas);
  const grafo = montarGrafo({ acervo: acervoFalso(achados), editais: EDITAIS, modelo, provedor, disjuntor: new Disjuntor(), canal });
  const eventos: Evento[] = [];
  for await (const parte of await grafo.stream({ pergunta }, { streamMode: 'updates' })) {
    for (const { evento } of Object.values(parte)) eventos.push(evento as Evento);
  }
  const ultimo = eventos.at(-1) as Extract<Evento, { etapa: 'conferir' }>;
  return { eventos, caminho: eventos.map((evento) => evento.etapa), resposta: ultimo.resposta as Resposta, chamadas, termos };
}
