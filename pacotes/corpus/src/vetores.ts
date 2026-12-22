import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { DIMENSOES, ErroExplicado } from '@rag/modelo';
import { dividirEdital } from './dividir.ts';
import type { Edital, Trecho } from './tipos.ts';

const PASTA = new URL('../dados/vetores/', import.meta.url);

export interface TrechoComVetor extends Trecho {
  vetor: number[];
}

/** Texto que vira vetor. Sozinha, uma cláusula não diz de qual edital é: o cabeçalho resolve isso. */
export function textoParaBusca(edital: Edital, trecho: Trecho): string {
  return `Pregão ${edital.pregao} de ${edital.municipio}, ${edital.assunto}. ${trecho.secao}.\n${trecho.texto}`;
}

/** Junta os trechos com os vetores versionados. Recusa vetor calculado para outra versão do texto. */
export function lerTrechos(edital: Edital): TrechoComVetor[] {
  const trechos = dividirEdital(edital);
  const caminho = new URL(`${edital.id}.bin`, PASTA);
  const arquivo = existsSync(caminho) ? readFileSync(caminho) : Buffer.alloc(0);
  const marca = arquivo.subarray(0, TAMANHO_DA_MARCA);
  if (!marca.equals(marcar(edital, trechos))) {
    throw new ErroExplicado(`Os vetores de ${edital.id} não correspondem ao texto atual. Rode npm run dados:vetores com o Ollama ligado.`);
  }
  const numeros = arquivo.subarray(TAMANHO_DA_MARCA);
  return trechos.map((trecho, posicao) => ({
    ...trecho,
    vetor: Array.from({ length: DIMENSOES }, (_, coluna) => numeros.readFloatLE((posicao * DIMENSOES + coluna) * 4)),
  }));
}

export function temVetores(edital: Edital): boolean {
  const caminho = new URL(`${edital.id}.bin`, PASTA);
  return existsSync(caminho) && readFileSync(caminho).subarray(0, TAMANHO_DA_MARCA).equals(marcar(edital, dividirEdital(edital)));
}

/** Arquivo binário: a marca do texto e, depois, um número de 4 bytes por dimensão. */
export function guardarVetores(edital: Edital, trechos: Trecho[], vetores: number[][]): void {
  writeFileSync(new URL(`${edital.id}.bin`, PASTA), Buffer.concat([marcar(edital, trechos), Buffer.from(new Float32Array(vetores.flat()).buffer)]));
}

const TAMANHO_DA_MARCA = 32;

function marcar(edital: Edital, trechos: Trecho[]): Buffer {
  return createHash('sha256').update(trechos.map((trecho) => textoParaBusca(edital, trecho)).join('\0')).digest();
}
