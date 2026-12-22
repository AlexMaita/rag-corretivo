import { type Edital, lerEditais, type TrechoComVetor } from '@rag/corpus';
import { Acervo } from '../src/acervo.ts';
import type { Conexao } from '../src/conexao.ts';
import { ingerirEdital } from '../src/ingerir.ts';

export const HOJE = new Date('2026-12-22T12:00:00Z');

/** Vetor com um 1 na posição pedida. Dois vetores de posições diferentes não têm nada em comum. */
export function eixo(posicao: number, peso = 1): number[] {
  const vetor = Array.from({ length: 768 }, () => 0);
  vetor[posicao] = peso;
  vetor[767] = 1 - peso;
  return vetor;
}

export function editalDeTeste(outros: Partial<Edital> = {}): Edital {
  return { ...lerEditais()[0]!, id: 'teste-1-2026', municipio: 'Teste', pregao: '1/2026', paginas: ['Página um do edital.', 'Página dois do edital.'], ...outros };
}

export function trecho(ordem: number, vetor: number[], outros: Partial<TrechoComVetor> = {}): TrechoComVetor {
  return { id: `teste-1-2026-p1-${ordem}`, edital: 'teste-1-2026', pagina: 1, inicio: 0, fim: 10, secao: '1. DO OBJETO', texto: `Trecho ${ordem}`, vetor, ...outros };
}

/** Banco com dois editais, cada um com dois trechos. */
export async function povoar({ banco }: Conexao): Promise<Acervo> {
  await ingerirEdital(banco, editalDeTeste(), [trecho(1, eixo(0)), trecho(2, eixo(1))]);
  const outro = { edital: 'outro-2-2026' };
  await ingerirEdital(banco, editalDeTeste({ id: 'outro-2-2026', municipio: 'Outro', pregao: '2/2026' }), [
    trecho(1, eixo(0, 0.9), { ...outro, id: 'outro-2-2026-p1-1' }),
    trecho(2, eixo(2), { ...outro, id: 'outro-2-2026-p2-1', pagina: 2 }),
  ]);
  return new Acervo(banco);
}
