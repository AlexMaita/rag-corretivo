import { lerEditais, lerTrechos } from '@rag/corpus';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Acervo, prepararAcervo } from '../src/indice.ts';

// Precisa do banco do compose: docker compose up -d --wait banco
const URL_DO_BANCO = process.env.BANCO_URL || 'postgres://rag:senha-local@127.0.0.1:5443/rag';
const AGORA = new Date('2026-12-22T12:00:00Z');

type Montado = Awaited<ReturnType<typeof prepararAcervo>>;
let pglite: Montado;
let postgres: Montado;
beforeAll(async () => {
  pglite = await prepararAcervo(undefined);
  // Duas vezes, para provar que gravar de novo não muda nada.
  await (await prepararAcervo(URL_DO_BANCO)).fechar();
  postgres = await prepararAcervo(URL_DO_BANCO);
  await postgres.acervo.esvaziarWeb();
});
afterAll(async () => {
  await postgres?.acervo.esvaziarWeb();
  await postgres?.fechar();
  await pglite?.fechar();
});

/** Um a cada 40 trechos, com o começo do texto e o vetor dele usados como se fossem uma pergunta. */
const consultas = lerEditais()
  .flatMap(lerTrechos)
  .filter((_, ordem) => ordem % 40 === 0)
  .map(({ texto, vetor, edital }) => ({ texto: texto.slice(0, 80), vetor, edital }));

/** A distância sai com diferença na sétima casa, porque cada motor soma os números em uma ordem. O que tem de ser igual é a lista. */
async function comparar(consultar: (acervo: Acervo) => Promise<{ semelhanca?: number }[]>): Promise<void> {
  const [deUm, deOutro] = [await consultar(pglite.acervo), await consultar(postgres.acervo)];
  const semNumero = (linhas: { semelhanca?: number }[]) => linhas.map(({ semelhanca: _, ...linha }) => linha);
  expect(semNumero(deOutro)).toEqual(semNumero(deUm));
  for (const [ordem, linha] of deUm.entries()) if (linha.semelhanca !== undefined) expect(deOutro[ordem]!.semelhanca).toBeCloseTo(linha.semelhanca, 5);
}

test('são mesmo dois motores', () => {
  expect([pglite.motor, postgres.motor]).toEqual(['PGlite', 'PostgreSQL']);
});

test('os dois bancos têm os mesmos editais e as mesmas páginas', async () => {
  await comparar((acervo) => acervo.listarEditais());
  for (const { id, paginas } of lerEditais()) expect(await postgres.acervo.lerPagina(id, paginas.length)).toBe(paginas.at(-1));
});

test('a busca devolve os mesmos trechos, na mesma ordem, com e sem filtro de edital', async () => {
  expect(consultas.length).toBeGreaterThan(15);
  for (const { edital, ...consulta } of consultas) {
    await comparar((acervo) => acervo.buscar({ ...consulta, edital: null, agora: AGORA, limite: 6 }));
    await comparar((acervo) => acervo.buscar({ ...consulta, edital, agora: AGORA, limite: 6 }));
  }
});

test('com pontos iguais, o desempate também é o mesmo', async () => {
  for (const { vetor, edital } of consultas) {
    for (const texto of ['valor total estimado', 'prazo de entrega', 'multa por atraso', 'município']) {
      await comparar((acervo) => acervo.buscar({ texto, vetor, edital, agora: AGORA, limite: 20 }));
    }
  }
});

test('o que venceu na web fica de fora nos dois', async () => {
  const [{ vetor }] = consultas as [(typeof consultas)[0]];
  const pagina = { termo: 't', titulo: 'Artigo', endereco: 'https://exemplo.org/a', texto: 'Texto', coletadoEm: AGORA, vetor };
  for (const { acervo } of [pglite, postgres]) {
    await acervo.guardarDaWeb([{ ...pagina, id: 'vale', validoAte: new Date('2026-12-29T12:00:00Z') }, { ...pagina, id: 'venceu', validoAte: new Date('2026-12-21T12:00:00Z') }]);
    const ids = (await acervo.buscar({ texto: 'Texto', vetor, edital: null, agora: AGORA, limite: 6 })).map(({ id }) => id);
    expect(ids).toContain('vale');
    expect(ids).not.toContain('venceu');
  }
});
