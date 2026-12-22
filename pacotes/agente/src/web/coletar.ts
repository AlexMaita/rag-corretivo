import { createHash } from 'node:crypto';
import type { Acervo, TrechoDaWeb } from '@rag/banco';
import { type Canal, type Modelo, SemGravacao } from '@rag/modelo';
import type { Pagina, Provedor } from './provedor.ts';
import { type Disjuntor, insistir } from './resiliencia.ts';

const TAMANHO = 1000;
const SOBREPOSICAO = 100;
const TRECHOS_POR_PAGINA = 8;
const VALIDADE_EM_DIAS = 7;

export interface Coleta {
  paginas: { titulo: string; endereco: string; trechos: number }[];
  falhas: string[];
}

interface Recursos {
  acervo: Pick<Acervo, 'guardarDaWeb'>;
  modelo: Modelo;
  provedor: Provedor;
  disjuntor: Disjuntor;
  canal: Canal;
}

/** Busca cada termo, divide as páginas, calcula os vetores e grava com prazo. Falha vira aviso, nunca erro. */
export async function coletar(termos: string[], { acervo, modelo, provedor, disjuntor, canal }: Recursos): Promise<Coleta> {
  const coleta: Coleta = { paginas: [], falhas: [] };
  const vistas = new Set<string>();
  for (const termo of termos) {
    try {
      const paginas = await disjuntor.executar(() => insistir((sinal) => provedor.buscar(termo, sinal)));
      for (const pagina of paginas) {
        if (vistas.has(pagina.endereco) || !pagina.texto) continue;
        vistas.add(pagina.endereco);
        const trechos = await prepararTrechos(pagina, termo, modelo, canal.agora());
        await acervo.guardarDaWeb(trechos);
        coleta.paginas.push({ titulo: pagina.titulo, endereco: pagina.endereco, trechos: trechos.length });
      }
    } catch (erro) {
      if (erro instanceof SemGravacao) throw erro;
      coleta.falhas.push(`Busca por "${termo}": ${(erro as Error).message}.`);
    }
  }
  return coleta;
}

async function prepararTrechos({ titulo, endereco, texto }: Pagina, termo: string, modelo: Modelo, agora: Date): Promise<TrechoDaWeb[]> {
  const textos = dividirTexto(texto).slice(0, TRECHOS_POR_PAGINA);
  const vetores = await modelo.vetorizar(textos.map((trecho) => `${titulo}.\n${trecho}`), 'documento');
  const validoAte = new Date(agora.getTime() + VALIDADE_EM_DIAS * 24 * 60 * 60 * 1000);
  const marca = createHash('sha256').update(endereco).digest('hex').slice(0, 16);
  return textos.map((trecho, ordem) => ({ id: `${marca}-${ordem + 1}`, termo, titulo, endereco, texto: trecho, coletadoEm: agora, validoAte, vetor: vetores[ordem]! }));
}

/** Pedaços de 1000 letras, com 100 repetidas entre vizinhos, cortados entre palavras. */
export function dividirTexto(texto: string): string[] {
  const limpo = texto.replace(/\s+/g, ' ').trim();
  const pedacos: string[] = [];
  let inicio = 0;
  while (inicio < limpo.length) {
    const limite = inicio + TAMANHO;
    const espaco = limpo.lastIndexOf(' ', limite);
    const fim = limite >= limpo.length ? limpo.length : espaco > inicio + SOBREPOSICAO ? espaco : limite;
    pedacos.push(limpo.slice(inicio, fim).trim());
    if (fim === limpo.length) break;
    const volta = limpo.indexOf(' ', fim - SOBREPOSICAO);
    inicio = volta > inicio && volta < fim ? volta + 1 : fim;
  }
  return pedacos;
}
