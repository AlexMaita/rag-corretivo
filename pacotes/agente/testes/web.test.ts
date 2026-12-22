import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Canal } from '@rag/modelo';
import { coletar, dividirTexto } from '../src/web/coletar.ts';
import { exigirSucesso, type Provedor } from '../src/web/provedor.ts';
import { Disjuntor, insistir } from '../src/web/resiliencia.ts';
import { criarSerper, lerTexto } from '../src/web/serper.ts';
import { criarWikipedia } from '../src/web/wikipedia.ts';
import { acervoFalso, HOJE, modeloFalso, provedorFalso } from './apoio.ts';

const semEspera = async () => {};
const falha = () => Promise.reject(new Error('fora do ar'));

test('espera o tempo que o serviço pede, até o teto de 10 segundos', async () => {
  const esperas: number[] = [];
  const pedir = (segundos: string) => insistir(async () => exigirSucesso(new Response('', { status: 429, headers: { 'retry-after': segundos } }), 'O serviço'), async (ms) => esperas.push(ms));
  await expect(pedir('5')).rejects.toThrow('O serviço respondeu 429');
  await expect(pedir('60')).rejects.toThrow('O serviço respondeu 429');
  expect(esperas).toEqual([5000, 5000, 10_000, 10_000]);
});

describe('disjuntor', () => {
  let agora = 0;
  let disjuntor: Disjuntor;
  beforeEach(() => {
    agora = 0;
    disjuntor = new Disjuntor(() => agora);
  });

  test('abre na terceira falha seguida e recusa sem chamar o serviço', async () => {
    for (let vez = 0; vez < 3; vez++) await expect(disjuntor.executar(falha)).rejects.toThrow('fora do ar');
    const servico = vi.fn(async () => 'ok');
    await expect(disjuntor.executar(servico)).rejects.toThrow('em pausa');
    expect(servico).not.toHaveBeenCalled();
  });

  test('um sucesso no meio zera a contagem', async () => {
    for (const acao of [falha, falha, async () => 'ok', falha, falha]) await disjuntor.executar<unknown>(acao).catch(() => {});
    expect(disjuntor.aberto).toBe(false);
  });

  test('depois de 30 segundos testa de novo: sucesso fecha, falha reabre', async () => {
    for (let vez = 0; vez < 3; vez++) await disjuntor.executar(falha).catch(() => {});
    agora = 30_000;
    await disjuntor.executar(falha).catch(() => {});
    expect(disjuntor.aberto).toBe(true);
    agora = 60_000;
    expect(await disjuntor.executar(async () => 'ok')).toBe('ok');
    expect(disjuntor.aberto).toBe(false);
  });
});

test('insiste três vezes, dobrando a espera, e devolve o último erro', async () => {
  const esperas: number[] = [];
  const acao = vi.fn(falha);
  await expect(insistir(acao, async (ms) => esperas.push(ms))).rejects.toThrow('fora do ar');
  expect(acao).toHaveBeenCalledTimes(3);
  expect(esperas).toEqual([200, 400]);
  expect(await insistir(vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue('ok'), semEspera)).toBe('ok');
});

describe('coleta', () => {
  const canal: Canal = { buscar: fetch, cronometro: () => 0, agora: () => HOJE };
  const { modelo } = modeloFalso({ avaliacoes: [], redacao: null });

  test('grava a página em trechos com validade de sete dias e não repete endereço', async () => {
    const acervo = acervoFalso([]);
    const { provedor } = provedorFalso([{ titulo: 'Artigo', endereco: 'https://exemplo.org/a', texto: 'palavra '.repeat(300) }]);
    const coleta = await coletar(['um termo', 'outro termo'], { acervo, modelo, provedor, disjuntor: new Disjuntor(), canal });
    expect(coleta).toEqual({ paginas: [{ titulo: 'Artigo', endereco: 'https://exemplo.org/a', trechos: 3 }], falhas: [] });
    expect(acervo.daWeb).toHaveLength(3);
    expect(acervo.daWeb[0]).toMatchObject({ coletadoEm: HOJE, validoAte: new Date('2026-12-29T12:00:00Z') });
  });

  test('um termo que falha não impede o outro', async () => {
    const provedor: Provedor = {
      nome: 'falso',
      buscar: async (termo) => (termo === 'ruim' ? falha() : [{ titulo: 'Bom', endereco: 'https://exemplo.org/b', texto: 'texto da página' }]),
    };
    const coleta = await coletar(['ruim', 'bom'], { acervo: acervoFalso([]), modelo, provedor, disjuntor: new Disjuntor(), canal });
    expect(coleta.falhas).toEqual(['Busca por "ruim": fora do ar.']);
    expect(coleta.paginas).toHaveLength(1);
  });

  test('divide em até mil letras, repetindo o fim de um pedaço no começo do outro', () => {
    const texto = Array.from({ length: 400 }, (_, numero) => `palavra${numero}`).join(' ');
    const pedacos = dividirTexto(texto);
    expect(Math.max(...pedacos.map((pedaco) => pedaco.length))).toBeLessThanOrEqual(1000);
    for (const [posicao, pedaco] of pedacos.slice(1).entries()) expect(pedacos[posicao]).toContain(pedaco.slice(0, 60));
    expect(new Set(pedacos.join(' ').split(' ')).size).toBe(400);
    expect(dividirTexto('')).toEqual([]);
    expect(dividirTexto('x'.repeat(2500))).toHaveLength(3);
  });
});

// Os dois provedores passam pelas mesmas provas, cada um com a resposta no formato da documentação do serviço.
const json = (corpo: object) => new Response(JSON.stringify(corpo), { headers: { 'content-type': 'application/json' } });
const html = (corpo: string) => new Response(corpo, { headers: { 'content-type': 'text/html; charset=utf-8' } });

const PROVEDORES = {
  Wikipédia: {
    criar: criarWikipedia,
    responder: (url: URL) =>
      url.searchParams.get('list') === 'search'
        ? json({ query: { search: [{ pageid: 7, title: 'SINAPI' }] } })
        : json({ query: { pages: [{ pageid: 7, title: 'SINAPI', fullurl: 'https://pt.wikipedia.org/wiki/SINAPI', extract: 'Sistema de custos da construção civil.' }] } }),
  },
  Serper: {
    criar: (buscar: typeof fetch) => criarSerper('chave-de-teste', buscar),
    responder: (url: URL) =>
      url.hostname === 'google.serper.dev'
        ? json({ organic: [{ title: 'SINAPI', link: 'https://exemplo.gov.br/sinapi', snippet: '...' }] })
        : html('<html><body><nav>Menu</nav><main><h1>SINAPI</h1><script>x()</script><p>Sistema de custos da construção civil.</p></main></body></html>'),
  },
};

describe.each(Object.entries(PROVEDORES))('contrato do provedor %s', (_nome, { criar, responder }) => {
  const sinal = AbortSignal.timeout(5000);

  test('devolve título, endereço e texto sem marcação', async () => {
    const paginas = await criar(async (pedido) => responder(new URL(String(pedido)))).buscar('sinapi', sinal);
    expect(paginas).toHaveLength(1);
    expect(paginas[0]!.titulo).toContain('SINAPI');
    expect(paginas[0]!.endereco).toMatch(/^https:\/\//);
    expect(paginas[0]!.texto).toContain('Sistema de custos da construção civil.');
    expect(paginas[0]!.texto).not.toMatch(/[<>]|Menu|x\(\)/);
  });

  test('erro do serviço vira exceção com o código', async () => {
    await expect(criar(async () => new Response('', { status: 503 })).buscar('sinapi', sinal)).rejects.toThrow('503');
  });
});

test('a Wikipédia avisa que está sobrecarregada com 200 e um cabeçalho', async () => {
  const ocupada = new Response('{"error":{}}', { headers: { 'mediawiki-api-error': 'cirrussearch-too-busy-error' } });
  await expect(criarWikipedia(async () => ocupada).buscar('BTU', AbortSignal.timeout(5000))).rejects.toThrow('cirrussearch-too-busy-error');
});

test('sem artigo com todas as palavras, a Wikipédia procura por qualquer uma', async () => {
  const buscas: string[] = [];
  const provedor = criarWikipedia(async (pedido) => {
    const url = new URL(String(pedido));
    if (url.searchParams.get('list') !== 'search') return PROVEDORES.Wikipédia.responder(url);
    buscas.push(url.searchParams.get('srsearch')!);
    return json({ query: { search: buscas.length === 1 ? [] : [{ pageid: 7 }] } });
  });
  expect(await provedor.buscar('Tabela SINAPI', AbortSignal.timeout(5000))).toHaveLength(1);
  expect(buscas).toEqual(['Tabela SINAPI', 'Tabela OR SINAPI']);
});

test('o Serper pula página que não abre e mantém a outra', async () => {
  const provedor = criarSerper('chave', async (pedido) => {
    const { hostname } = new URL(String(pedido));
    if (hostname === 'google.serper.dev') return json({ organic: [{ title: 'A', link: 'https://a.org' }, { title: 'B', link: 'https://b.org' }] });
    return hostname === 'a.org' ? falha() : html('<p>Texto de B</p>');
  });
  expect(await provedor.buscar('termo', AbortSignal.timeout(5000))).toEqual([{ titulo: 'B', endereco: 'https://b.org', texto: 'Texto de B' }]);
});

test('texto do HTML mantém os parágrafos', () => {
  expect(lerTexto('<body><p>Um.</p><p>Dois &amp; três.</p><footer>fim</footer></body>')).toBe('Um.\nDois & três.');
});
