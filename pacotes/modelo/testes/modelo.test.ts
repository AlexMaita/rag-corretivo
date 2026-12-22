import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import { criarModelo, DIMENSOES, lerServico, SERVICO_LOCAL } from '../src/modelo.ts';

const esquema = z.object({ basta: z.boolean() });
const pedido = { esquema, mensagens: [{ role: 'user' as const, content: 'Basta?' }], maximo: 50 };

function responder(content: string) {
  return vi.fn(async (..._: Parameters<typeof fetch>) => Response.json({ choices: [{ message: { content } }], usage: { prompt_tokens: 12, completion_tokens: 3 } }));
}

describe('texto', () => {
  test('pede o formato pelo esquema e devolve o valor lido com os tokens', async () => {
    const buscar = responder('{"basta":true}');
    expect(await criarModelo(SERVICO_LOCAL, buscar).perguntar(pedido)).toEqual({ valor: { basta: true }, tokens: { entrada: 12, saida: 3 } });
    const corpo = JSON.parse(buscar.mock.calls[0]![1]!.body as string);
    expect(corpo).toMatchObject({ model: 'qwen3:4b-instruct', temperature: 0, seed: 7, max_tokens: 50, response_format: { json_schema: { schema: { required: ['basta'] } } } });
  });

  test.each(['não sei', '{"basta":"talvez"}', '{"basta":tr'])('fora do formato vira nulo, com os tokens contados: %s', async (texto) => {
    expect(await criarModelo(SERVICO_LOCAL, responder(texto)).perguntar(pedido)).toEqual({ valor: null, tokens: { entrada: 12, saida: 3 } });
  });

  test('serviço desligado e resposta de erro viram mensagem que diz o que fazer', async () => {
    await expect(criarModelo(SERVICO_LOCAL, () => Promise.reject(new TypeError('fetch failed'))).perguntar(pedido)).rejects.toThrow('Confira se o serviço está ligado');
    await expect(criarModelo(SERVICO_LOCAL, async () => new Response('', { status: 401 })).perguntar(pedido)).rejects.toThrow('erro 401');
  });
});

describe('vetores', () => {
  const emBase64 = (numeros: number[]) => Buffer.from(new Float32Array(numeros).buffer).toString('base64');

  test('põe o prefixo do papel e lê os dois formatos de resposta', async () => {
    const vetor = Array.from({ length: DIMENSOES }, (_, posicao) => posicao % 4);
    const buscar = vi.fn(async (..._: Parameters<typeof fetch>) => Response.json({ data: [{ embedding: emBase64(vetor) }, { embedding: vetor }] }));
    expect(await criarModelo(SERVICO_LOCAL, buscar).vetorizar(['a', 'b'], 'documento')).toEqual([vetor, vetor]);
    expect(JSON.parse(buscar.mock.calls[0]![1]!.body as string).input).toEqual(['search_document: a', 'search_document: b']);
  });

  test('recusa vetor de outro tamanho', async () => {
    await expect(criarModelo(SERVICO_LOCAL, async () => Response.json({ data: [{ embedding: [1, 2] }] })).vetorizar(['a'], 'pergunta')).rejects.toThrow('768 posições');
  });
});

test('o .env vazio usa a demonstração, e pela metade é erro', () => {
  expect(lerServico({})).toBeNull();
  expect(lerServico({ LLM_BASE_URL: 'http://x/v1', LLM_MODEL: 'm' })).toMatchObject({ urlDosVetores: 'http://x/v1', modeloDosVetores: 'nomic-embed-text' });
  expect(() => lerServico({ LLM_MODEL: 'm' })).toThrow('juntos');
});
