import { expect, test } from 'vitest';
import { acharArtigos, lerLista, montarLista } from '../src/fontes.ts';

test('todo artigo da Wikipédia guardado nas gravações tem crédito em FONTES.md', () => {
  expect(acharArtigos().size).toBeGreaterThan(0);
  expect(lerLista().replaceAll('\r\n', '\n')).toBe(montarLista());
});
