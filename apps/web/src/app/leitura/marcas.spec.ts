import { marcarPagina } from './marcas';

const PAGINA = 'Título\nPrimeira frase. Segunda frase.\nOutro parágrafo.';

describe('marcas na página', () => {
  it('marca só o trecho citado, no lugar dele', () => {
    const inicio = PAGINA.indexOf('Segunda');
    const [titulo, frases, resto] = marcarPagina(PAGINA, [{ numero: 2, inicio, fim: inicio + 'Segunda frase.'.length }]);
    expect(titulo).toEqual([{ texto: 'Título', numero: null, comeco: false }]);
    expect(frases).toEqual([{ texto: 'Primeira frase. ', numero: null, comeco: false }, { texto: 'Segunda frase.', numero: 2, comeco: true }]);
    expect(resto?.[0]?.numero).toBeNull();
  });

  it('trecho que passa por vários parágrafos tem um número só, no começo', () => {
    const paragrafos = marcarPagina(PAGINA, [{ numero: 1, inicio: 0, fim: PAGINA.length }]);
    expect(paragrafos.flat().map((pedaco) => [pedaco.numero, pedaco.comeco])).toEqual([[1, true], [1, false], [1, false]]);
  });

  it('duas citações na mesma página e nenhuma letra perdida', () => {
    const paragrafos = marcarPagina(PAGINA, [{ numero: 1, inicio: 0, fim: 6 }, { numero: 3, inicio: 38, fim: 53 }]);
    expect(paragrafos.map((pedacos) => pedacos.map((pedaco) => pedaco.texto).join('')).join('\n')).toBe(PAGINA);
    expect(paragrafos.flat().filter((pedaco) => pedaco.numero).map((pedaco) => pedaco.numero)).toEqual([1, 3]);
  });
});
