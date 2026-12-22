import type { Acervo } from '@rag/banco';
import type { Edital, Evento, Fonte, Frase, Resposta } from '@rag/contratos';
import type { Canal, Modelo } from '@rag/modelo';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { conferirFrases } from './conferencia.ts';
import { daConselho, pedeConselho, RECUSA } from './dominio.ts';
import { listarReferencias, numerar } from './fontes.ts';
import { Avaliacao, lerFrases, pedirAvaliacao, pedirResposta, Redacao } from './instrucoes.ts';
import { acharLugar } from './lugar.ts';
import { coletar } from './web/coletar.ts';
import type { Provedor } from './web/provedor.ts';
import type { Disjuntor } from './web/resiliencia.ts';

export const MAXIMO_DE_VOLTAS = 2;
const TRECHOS_NO_CONTEXTO = 6;
/** Depois de ir à web, repetir só os trechos que não bastaram seria perder a volta. */
const COM_A_WEB = { limite: 8, vagasDaWeb: 3 };
const SEM_USO = { entrada: 0, saida: 0 };

export interface Recursos {
  acervo: Pick<Acervo, 'buscar' | 'guardarDaWeb'>;
  editais: Edital[];
  modelo: Modelo;
  provedor: Provedor;
  disjuntor: Disjuntor;
  canal: Canal;
}

const Estado = Annotation.Root({
  pergunta: Annotation<string>,
  /** O que cada etapa conta para fora. A API manda este campo para a tela assim que a etapa termina. */
  evento: Annotation<Evento>,
  conselho: Annotation<boolean>,
  edital: Annotation<string | null>,
  foraDoCorpus: Annotation<string | null>,
  /** Quantas vezes já passou por recuperar e avaliar. */
  volta: Annotation<number>({ reducer: (_, nova) => nova, default: () => 0 }),
  vetor: Annotation<number[]>,
  fontes: Annotation<Fonte[]>({ reducer: (_, novas) => novas, default: () => [] }),
  basta: Annotation<boolean>,
  procurar: Annotation<string[]>,
  paginasNovas: Annotation<number>,
  avisos: Annotation<string[]>({ reducer: (antes, novos) => [...antes, ...novos], default: () => [] }),
  frases: Annotation<Frase[]>({ reducer: (_, novas) => novas, default: () => [] }),
});

type EstadoAtual = typeof Estado.State;

/**
 * triar → recuperar → avaliar → responder → conferir
 *             ↑          ↓
 *             └── buscar na web
 */
export function montarGrafo({ acervo, editais, modelo, provedor, disjuntor, canal }: Recursos) {
  const { cronometro } = canal;

  /** Sem modelo: barra pedido de conselho e descobre de qual edital é a pergunta. */
  function triar({ pergunta }: EstadoAtual) {
    const inicio = cronometro();
    const conselho = pedeConselho(pergunta);
    const lugar = acharLugar(pergunta, editais);
    return { conselho, ...lugar, evento: { etapa: 'triar' as const, volta: 0, ms: desde(inicio), tokens: SEM_USO, conselho, ...lugar } };
  }

  async function recuperar({ pergunta, edital, volta, vetor }: EstadoAtual) {
    const inicio = cronometro();
    const daPergunta = vetor ?? (await modelo.vetorizar([pergunta], 'pergunta'))[0]!;
    const achados = await acervo.buscar({ texto: pergunta, vetor: daPergunta, edital, agora: canal.agora(), ...(volta === 0 ? { limite: TRECHOS_NO_CONTEXTO } : COM_A_WEB) });
    const fontes = numerar(achados);
    const mostrados = fontes.map((fonte, posicao) => ({ fonte, semelhanca: achados[posicao]!.semelhanca }));
    return { vetor: daPergunta, fontes, volta: volta + 1, evento: { etapa: 'recuperar' as const, volta: volta + 1, ms: desde(inicio), tokens: SEM_USO, achados: mostrados } };
  }

  /** O modelo dá o veredito e o código confere o que dá para conferir sem ele. */
  async function avaliar({ pergunta, fontes, volta, foraDoCorpus }: EstadoAtual) {
    const inicio = cronometro();
    const { valor, tokens } = await modelo.perguntar({ esquema: Avaliacao, mensagens: pedirAvaliacao(pergunta, fontes), maximo: 300 });
    const lida = valor ?? { analise: 'O modelo respondeu fora do formato.', basta: false, procurar: [] };
    const temWeb = fontes.some((fonte) => fonte.tipo === 'web');
    const regra = lida.basta && foraDoCorpus && !temWeb ? `A pergunta cita ${foraDoCorpus}, que não está entre os editais guardados.` : null;
    const basta = lida.basta && !regra;
    const procurar = basta ? [] : limparTermos(lida.procurar, foraDoCorpus ?? pergunta);
    return { basta, procurar, evento: { etapa: 'avaliar' as const, volta, ms: desde(inicio), tokens, basta, motivo: lida.analise, procurar, regra } };
  }

  async function buscarNaWeb({ procurar, volta }: EstadoAtual) {
    const inicio = cronometro();
    const { paginas, falhas } = await coletar(procurar, { acervo, modelo, provedor, disjuntor, canal });
    const avisos = falhas.length > 0 ? ['A busca na web falhou. A resposta usa só o que já estava guardado.'] : [];
    return { paginasNovas: paginas.length, avisos, evento: { etapa: 'buscar-na-web' as const, volta, ms: desde(inicio), tokens: SEM_USO, provedor: provedor.nome, paginas, falhas } };
  }

  async function responder({ pergunta, fontes, volta }: EstadoAtual) {
    const inicio = cronometro();
    const { valor, tokens } = await modelo.perguntar({ esquema: Redacao, mensagens: pedirResposta(pergunta, fontes), maximo: 500 });
    const frases = lerFrases(valor);
    return { frases, evento: { etapa: 'responder' as const, volta, ms: desde(inicio), tokens, frases } };
  }

  /** Sem modelo: o que sai daqui é o que a pessoa lê. */
  function conferir({ pergunta, conselho, fontes, frases, basta, volta, avisos }: EstadoAtual) {
    const inicio = cronometro();
    const resposta = conselho || daConselho(frases.map((frase) => frase.texto).join(' ')) ? recusar() : fechar({ pergunta, fontes, frases, basta, avisos });
    return { evento: { etapa: 'conferir' as const, volta, ms: desde(inicio), tokens: SEM_USO, resposta } };
  }

  function desde(inicio: number): number {
    return Math.round(cronometro() - inicio);
  }

  return new StateGraph(Estado)
    .addNode('triar', triar)
    .addNode('recuperar', recuperar)
    .addNode('avaliar', avaliar)
    .addNode('buscar-na-web', buscarNaWeb)
    .addNode('responder', responder)
    .addNode('conferir', conferir)
    .addEdge(START, 'triar')
    .addConditionalEdges('triar', ({ conselho }) => (conselho ? 'conferir' : 'recuperar'), ['conferir', 'recuperar'])
    .addEdge('recuperar', 'avaliar')
    .addConditionalEdges('avaliar', ({ basta, volta }) => (basta || volta >= MAXIMO_DE_VOLTAS ? 'responder' : 'buscar-na-web'), ['responder', 'buscar-na-web'])
    // Sem página nova, recuperar e avaliar de novo daria o mesmo resultado.
    .addConditionalEdges('buscar-na-web', ({ paginasNovas }) => (paginasNovas > 0 ? 'recuperar' : 'responder'), ['recuperar', 'responder'])
    .addEdge('responder', 'conferir')
    .addEdge('conferir', END)
    .compile();
}

function recusar(): Resposta {
  return { desfecho: 'recusada', frases: [{ texto: RECUSA, fontes: [] }], retidas: [], fontes: [], referencias: [], avisos: [] };
}

function fechar({ pergunta, fontes, frases, basta, avisos }: Pick<EstadoAtual, 'pergunta' | 'fontes' | 'frases' | 'basta' | 'avisos'>): Resposta {
  const { aceitas, retidas } = conferirFrases(frases, fontes, pergunta);
  const { citadas, renumeradas } = juntarFontes(aceitas, fontes);
  if (citadas.length === 0) {
    return { desfecho: 'nao-encontrada', frases: [{ texto: 'Não encontrei essa informação nos editais guardados nem na busca na web.', fontes: [] }], retidas, fontes: [], referencias: [], avisos };
  }
  const parcial = basta ? [] : ['A avaliação não considerou os trechos suficientes. A resposta pode estar incompleta.'];
  return { desfecho: basta ? 'respondida' : 'parcial', frases: renumeradas, retidas, fontes: citadas, referencias: listarReferencias(citadas), avisos: [...avisos, ...parcial] };
}

/** Numera de novo, na ordem em que a resposta cita. Trecho não citado sai da lista. */
function juntarFontes(frases: Frase[], fontes: Fonte[]): { citadas: Fonte[]; renumeradas: Frase[] } {
  const numeros = [...new Set(frases.flatMap((frase) => frase.fontes))];
  const citadas = numeros.map((numero, posicao) => ({ ...fontes.find((fonte) => fonte.numero === numero)!, numero: posicao + 1 }));
  const renumeradas = frases.map(({ texto, fontes: antigas }) => ({ texto, fontes: antigas.map((numero) => numeros.indexOf(numero) + 1) }));
  return { citadas, renumeradas };
}

/** O modelo às vezes devolve frase no lugar de termo, ou nada. Sem termo, procura pelo próprio assunto da pergunta. */
function limparTermos(termos: string[], reserva: string): string[] {
  const limpos = termos.map((termo) => termo.replace(/["?.]/g, '').trim()).filter((termo) => termo.length > 2);
  return (limpos.length > 0 ? limpos : [reserva]).slice(0, 2).map((termo) => termo.slice(0, 80));
}

