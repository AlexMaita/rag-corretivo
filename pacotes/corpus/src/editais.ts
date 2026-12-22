import { readdirSync, readFileSync } from 'node:fs';
import type { Edital } from './tipos.ts';

const PASTA = new URL('../dados/editais/', import.meta.url);

/** Editais versionados no repositório, em ordem alfabética de id. */
export function lerEditais(): Edital[] {
  return readdirSync(PASTA)
    .filter((nome) => nome.endsWith('.json'))
    .sort()
    .map((nome) => JSON.parse(readFileSync(new URL(nome, PASTA), 'utf8')) as Edital);
}
