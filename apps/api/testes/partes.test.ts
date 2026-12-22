import { expect, test, vi } from 'vitest';
import { lerConfig } from '../src/config.ts';
import { Orcamento, OrcamentoEsgotado } from '../src/orcamento.ts';
import { criarRastreio } from '../src/rastreio.ts';
import { PERCURSO } from './apoio.ts';

test('o orçamento volta no dia seguinte', () => {
  let agora = new Date(2026, 11, 22, 23, 50);
  const orcamento = new Orcamento(100, () => agora);
  orcamento.gastar({ entrada: 90, saida: 10 });
  expect(() => orcamento.exigir()).toThrow(OrcamentoEsgotado);
  agora = new Date(2026, 11, 23, 0, 1);
  expect(() => orcamento.exigir()).not.toThrow();
});

test('linha vazia do .env conta como ausente, e o Langfuse só liga com os três campos', () => {
  const vazio = { PORTA_DA_TELA: '', BANCO_URL: '', LANGFUSE_BASE_URL: 'https://exemplo.org', LANGFUSE_PUBLIC_KEY: '', LANGFUSE_SECRET_KEY: '' };
  expect(lerConfig(vazio)).toMatchObject({ porta: 4221, endereco: '127.0.0.1', bancoUrl: undefined, langfuse: null, servico: null, limitePorMinuto: 20 });
  expect(lerConfig({ ...vazio, LANGFUSE_PUBLIC_KEY: 'a', LANGFUSE_SECRET_KEY: 'b' }).langfuse).toEqual({ url: 'https://exemplo.org', publica: 'a', secreta: 'b' });
});

const langfuse = { url: 'https://exemplo.org', publica: 'a', secreta: 'b' };

test('o traço leva a pergunta, uma linha por etapa e os tokens de quem usou modelo', async () => {
  const buscar = vi.fn(async (..._: Parameters<typeof fetch>) => new Response('{}'));
  await criarRastreio(langfuse, 'modelo', buscar).enviar('Pergunta', PERCURSO.map((evento) => ({ evento, fim: 5000 })));
  const [url, opcoes] = buscar.mock.calls[0]!;
  expect(url).toBe('https://exemplo.org/api/public/otel/v1/traces');
  expect(opcoes!.headers).toMatchObject({ authorization: `Basic ${btoa('a:b')}` });
  const { spans } = JSON.parse(opcoes!.body as string).resourceSpans[0].scopeSpans[0];
  expect(spans.map(({ name }: { name: string }) => name)).toEqual(['pergunta', 'triar', 'recuperar', 'avaliar', 'responder', 'conferir']);
  expect(spans.slice(1).every(({ parentSpanId }: { parentSpanId: string }) => parentSpanId === spans[0].spanId)).toBe(true);
  expect(spans[3]).toMatchObject({ startTimeUnixNano: '4100000000', endTimeUnixNano: '5000000000' });
  expect(JSON.stringify(spans[3])).toContain('"gen_ai.usage.input_tokens","value":{"intValue":1000}');
});

test('Langfuse fora do ar só deixa um aviso no terminal', async () => {
  const erros = vi.spyOn(console, 'error').mockImplementation(() => {});
  await criarRastreio(langfuse, 'modelo', async () => new Response('', { status: 401 })).enviar('Pergunta', [{ evento: PERCURSO[0]!, fim: 1 }]);
  expect(erros).toHaveBeenCalledWith(expect.stringContaining('Langfuse'), 'status 401');
  erros.mockRestore();
});
