import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { FastifyInstance } from 'fastify';
import { afterEach, expect, test } from 'vitest';
import { SemGravacao } from '@rag/modelo';
import { agenteFalso, subir } from './apoio.ts';

let servidor: FastifyInstance;
let cliente: Client;
afterEach(async () => {
  await cliente.close();
  await servidor.close();
});

async function conectar(partes: Parameters<typeof subir>[0] = {}) {
  servidor = await subir(partes);
  const endereco = await servidor.listen({ port: 0, host: '127.0.0.1' });
  cliente = new Client({ name: 'teste', version: '1.0.0' });
  await cliente.connect(new StreamableHTTPClientTransport(new URL('/mcp', endereco)));
}

test('oferece uma ferramenta e responde com as fontes', async () => {
  await conectar();
  expect((await cliente.listTools()).tools.map((ferramenta) => ferramenta.name)).toEqual(['perguntar_aos_editais']);
  const resultado = await cliente.callTool({ name: 'perguntar_aos_editais', arguments: { pergunta: 'Qual a garantia das lixeiras?' } });
  expect(resultado.structuredContent).toMatchObject({ desfecho: 'respondida', texto: 'A garantia é de 12 meses. [1]' });
  expect(resultado.content).toEqual([{ type: 'text', text: expect.stringContaining('[1] Pregão 49/2026 de Araruna (lixeiras duplas), página 32, publicado em 01/12/2026. https://pncp.gov.br/') }]);
});

test('falha volta como erro da ferramenta, com mensagem que explica', async () => {
  await conectar({ agente: agenteFalso([new SemGravacao()]) });
  const resultado = await cliente.callTool({ name: 'perguntar_aos_editais', arguments: { pergunta: 'Pergunta sem gravação' } });
  expect(resultado).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('resposta gravada') }] });
});
