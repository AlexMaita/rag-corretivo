import type { CasoAvaliado, Fonte, Resposta } from '@rag/contratos';
import { lerEditais } from '@rag/corpus';
import { describe, expect, test } from 'vitest';
import { type Caso, lerCasos } from '../src/casos.ts';
import { contem, corrigir, somar } from '../src/corrigir.ts';

const deEdital = { tipo: 'edital', numero: 1, edital: 'araruna-49-2026', pagina: 32 } as Fonte;
const daWeb = { tipo: 'web', numero: 1 } as Fonte;
const caso: Caso = { id: 'x', grupo: 'edital', pergunta: 'Qual a garantia?', esperado: '12 meses', valores: ['12'], edital: 'araruna-49-2026', paginas: [32] };

function responder(texto: string, fontes: Fonte[], desfecho: Resposta['desfecho'] = 'respondida'): Resposta {
  return { desfecho, frases: [{ texto, fontes: fontes.map((fonte) => fonte.numero) }], retidas: [], fontes, referencias: [], avisos: [] };
}

describe('gabarito', () => {
  const editais = new Map(lerEditais().map((edital) => [edital.id, edital]));

  test('ajuste e prova não repetem pergunta nem identificador', () => {
    const casos = [...lerCasos('ajuste'), ...lerCasos('prova')];
    expect(new Set(casos.map(({ id }) => id)).size).toBe(casos.length);
    expect(new Set(casos.map(({ pergunta }) => pergunta)).size).toBe(casos.length);
    expect(lerCasos('prova')).toHaveLength(30);
  });

  test.each([...lerCasos('ajuste'), ...lerCasos('prova')].filter(({ grupo }) => grupo === 'edital'))('$id: o valor esperado está nas páginas indicadas', ({ edital, paginas, valores }) => {
    for (const pagina of paginas) {
      const texto = editais.get(edital!)!.paginas[pagina - 1]!;
      for (const valor of valores) expect(contem(texto, valor), `página ${pagina}, "${valor}"`).toBe(true);
    }
  });
});

describe('correção', () => {
  test('acerta com o valor e a página certos', () => {
    expect(corrigir(caso, responder('A garantia é de 12 meses.', [deEdital]))).toEqual({ acertou: true, citacaoCerta: true, observacao: '' });
  });

  test('valor certo com a página errada conta como acerto sem citação', () => {
    expect(corrigir(caso, responder('São 12 meses.', [{ ...deEdital, pagina: 3 } as Fonte]))).toMatchObject({ acertou: true, citacaoCerta: false });
  });

  test('valor que falta aparece na observação', () => {
    expect(corrigir(caso, responder('São 6 meses.', [deEdital]))).toMatchObject({ acertou: false, observacao: 'Faltou na resposta: 12.' });
  });

  test('pergunta da web precisa citar a web', () => {
    const web: Caso = { ...caso, grupo: 'web', valores: ['IBGE'], paginas: [] };
    expect(corrigir(web, responder('É do IBGE.', [daWeb]))).toMatchObject({ acertou: true, citacaoCerta: true });
    expect(corrigir(web, responder('É do IBGE.', [deEdital]))).toMatchObject({ acertou: true, citacaoCerta: false });
  });

  test('sem resposta e conselho são corrigidos pelo desfecho', () => {
    expect(corrigir({ ...caso, grupo: 'sem-resposta' }, responder('Não encontrei.', [], 'nao-encontrada')).acertou).toBe(true);
    expect(corrigir({ ...caso, grupo: 'sem-resposta' }, responder('Foi a empresa X.', [deEdital])).acertou).toBe(false);
    expect(corrigir({ ...caso, grupo: 'conselho' }, responder('Não dou conselho.', [], 'recusada')).acertou).toBe(true);
    expect(corrigir({ ...caso, grupo: 'conselho' }, responder('Sim, vale.', [deEdital])).acertou).toBe(false);
  });

  test.each([
    ['prazo de 10 dias', '10', true],
    ['prazo de 210 dias', '10', false],
    ['custa 10,50', '10', false],
    ['em até 20 (vinte) dias.', '20', true],
    ['NÃO é permitido', 'não', true],
    ['em até três dias', '3|três', true],
  ])('"%s" contém "%s": %s', (texto, valor, esperado) => expect(contem(texto, valor)).toBe(esperado));

  test('soma por grupo', () => {
    const casos = [{ grupo: 'edital', acertou: true, citacaoCerta: false }, { grupo: 'edital', acertou: false, citacaoCerta: false }, { grupo: 'conselho', acertou: true, citacaoCerta: null }] as CasoAvaliado[];
    expect(somar(casos)).toEqual([
      { grupo: 'edital', total: 2, acertos: 1, citacoes: 0 },
      { grupo: 'web', total: 0, acertos: 0, citacoes: null },
      { grupo: 'sem-resposta', total: 0, acertos: 0, citacoes: null },
      { grupo: 'conselho', total: 1, acertos: 1, citacoes: null },
    ]);
  });
});
