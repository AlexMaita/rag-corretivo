import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { gravar, repetir } from '../src/canal.ts';
import { SemGravacao } from '../src/erros.ts';

let pasta: string;
beforeAll(() => {
  pasta = mkdtempSync(join(tmpdir(), 'gravacao-'));
});
afterAll(() => rmSync(pasta, { recursive: true }));

const pedido = { method: 'POST', headers: { authorization: 'Bearer segredo' }, body: '{"a":1}' };

test('repete o que gravou, em outro servidor, sem chamar a rede', async () => {
  const caminho = join(pasta, 'a.json');
  const servico = vi.fn(async () => Response.json({ resposta: 'olá' }));
  const gravador = gravar(caminho, servico);
  await gravador.buscar('http://127.0.0.1:11434/v1/chat', pedido);
  await gravador.buscar('http://127.0.0.1:11434/v1/chat', pedido);
  expect(servico).toHaveBeenCalledTimes(1);
  expect(readFileSync(caminho, 'utf8')).not.toContain('segredo');

  const canal = repetir(caminho)();
  expect(await (await canal.buscar('https://outro.exemplo/v1/chat', pedido)).json()).toEqual({ resposta: 'olá' });
  expect(canal.agora().toISOString()).toBe(gravador.agora().toISOString());
});

test('pedido que não foi gravado dá erro explicado', async () => {
  const caminho = join(pasta, 'b.json');
  await gravar(caminho, async () => new Response('ok')).buscar('http://x/v1/chat', pedido);
  await expect(repetir(caminho)().buscar('http://x/v1/chat', { ...pedido, body: '{"a":2}' })).rejects.toThrow(SemGravacao);
});

test('resposta de erro passa adiante e não é gravada', async () => {
  const servico = vi.fn(async () => new Response('ok')).mockResolvedValueOnce(new Response('', { status: 429 }));
  const { buscar } = gravar(join(pasta, 'c.json'), servico);
  expect((await buscar('http://x/v1/chat', pedido)).status).toBe(429);
  expect((await buscar('http://x/v1/chat', pedido)).status).toBe(200);
});

test('na repetição, o cronômetro soma o tempo que a resposta levou de verdade', async () => {
  const caminho = join(pasta, 'd.json');
  await gravar(caminho, async () => {
    await new Promise((resolve) => setTimeout(resolve, 60));
    return new Response('ok');
  }).buscar('http://x/v1/chat', pedido);
  const canal = repetir(caminho)();
  const inicio = canal.cronometro();
  await canal.buscar('http://x/v1/chat', pedido);
  expect(canal.cronometro() - inicio).toBeGreaterThanOrEqual(50);
});
