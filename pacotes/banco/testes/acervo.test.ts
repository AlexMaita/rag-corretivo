import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Acervo } from '../src/acervo.ts';
import { abrirPglite, type Conexao } from '../src/conexao.ts';
import { editais } from '../src/esquema.ts';
import { fundir } from '../src/fusao.ts';
import { ingerirEdital } from '../src/ingerir.ts';
import { editalDeTeste, eixo, HOJE, povoar, trecho } from './provas.ts';

let conexao: Conexao;
let acervo: Acervo;
beforeAll(async () => {
  conexao = await abrirPglite();
  acervo = await povoar(conexao);
  // O PGlite monta um banco inteiro na memória. Em máquina lenta, passa dos 10 s do padrão.
}, 60_000);
afterAll(() => conexao?.fechar());

const consulta = { texto: 'pergunta', vetor: eixo(0), edital: null, agora: HOJE, limite: 2 };
const daWeb = (id: string, validoAte: string) => ({
  id, termo: 'termo', titulo: 'Artigo', endereco: `https://exemplo.org/${id}`, texto: 'Texto da web', coletadoEm: HOJE, validoAte: new Date(validoAte), vetor: eixo(0),
});

test('devolve os mais próximos primeiro, com o edital e a página', async () => {
  const achados = await acervo.buscar(consulta);
  expect(achados.map((achado) => achado.id)).toEqual(['teste-1-2026-p1-1', 'outro-2-2026-p1-1']);
  expect(achados[0]).toMatchObject({ tipo: 'edital', municipio: 'Teste', pagina: 1, publicadoEm: '2026-12-01' });
  expect(achados[0]!.semelhanca).toBeCloseTo(1);
});

test('trecho com as palavras da pergunta passa na frente de outro com vetor parecido', async () => {
  await ingerirEdital(conexao.banco, editalDeTeste({ id: 'palavras-3-2026', municipio: 'Palavras', pregao: '3/2026' }), [
    trecho(1, eixo(0), { id: 'perto', edital: 'palavras-3-2026', texto: 'Disposições gerais' }),
    trecho(2, eixo(3), { id: 'longe', edital: 'palavras-3-2026', texto: 'O contratado entregará os materiais em vinte dias' }),
  ]);
  const naOrdem = async (texto: string) => (await acervo.buscar({ ...consulta, texto, edital: 'palavras-3-2026' })).map((achado) => achado.id);
  expect(await naOrdem('sem nada em comum')).toEqual(['perto', 'longe']);
  // "entrega" e "material" não estão no texto: quem casa é o radical.
  expect(await naOrdem('prazo de entrega do material')).toEqual(['longe', 'perto']);
  await conexao.banco.delete(editais).where(eq(editais.id, 'palavras-3-2026'));
});

test('limita ao edital citado na pergunta', async () => {
  const achados = await acervo.buscar({ ...consulta, edital: 'outro-2-2026' });
  expect(achados.map((achado) => achado.id)).toEqual(['outro-2-2026-p1-1', 'outro-2-2026-p2-1']);
});

test('página da web vencida é ignorada, e coletar de novo renova o prazo', async () => {
  await acervo.guardarDaWeb([daWeb('vencida', '2026-12-22T11:59:59Z'), daWeb('valida', '2026-12-29T12:00:00Z')]);
  const ids = async () => (await acervo.buscar({ ...consulta, limite: 9 })).map((achado) => achado.id);
  expect(await ids()).toContain('valida');
  expect(await ids()).not.toContain('vencida');
  await acervo.guardarDaWeb([daWeb('vencida', '2026-12-30T12:00:00Z')]);
  expect(await ids()).toContain('vencida');
});

test('vaga reservada garante lugar para a web, sem passar do limite', async () => {
  await acervo.guardarDaWeb([{ ...daWeb('distante', '2026-12-29T12:00:00Z'), vetor: eixo(9) }]);
  const tipos = async (vagasDaWeb: number) => (await acervo.buscar({ ...consulta, texto: 'trecho objeto', vagasDaWeb })).map((achado) => achado.tipo);
  expect(await tipos(0)).toEqual(['edital', 'edital']);
  expect(await tipos(1)).toEqual(['edital', 'web']);
});

test('gravar o mesmo edital de novo não duplica e apaga o trecho que sumiu', async () => {
  await ingerirEdital(conexao.banco, editalDeTeste({ assunto: 'assunto novo' }), [trecho(1, eixo(5), { texto: 'Texto corrigido' })]);
  const achados = await acervo.buscar({ ...consulta, edital: 'teste-1-2026', limite: 9 });
  expect(achados.filter((achado) => achado.tipo === 'edital')).toMatchObject([{ id: 'teste-1-2026-p1-1', texto: 'Texto corrigido', assunto: 'assunto novo' }]);
});

test('lê a página inteira e lista os editais com o total de páginas', async () => {
  expect(await acervo.lerPagina('teste-1-2026', 2)).toBe('Página dois do edital.');
  expect(await acervo.lerPagina('teste-1-2026', 3)).toBeNull();
  expect(await acervo.listarEditais()).toMatchObject([{ municipio: 'Outro', paginas: 2 }, { municipio: 'Teste', paginas: 2 }]);
});

test('a fusão usa a posição: aparecer nas duas listas vale mais que liderar uma', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((id) => ({ id })) as [{ id: string }, { id: string }, { id: string }];
  expect(fundir([[a, b], [c, b]]).map(({ id }) => id)).toEqual(['b', 'a', 'c']);
});
