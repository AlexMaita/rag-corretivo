import { Evento, Problema } from '@rag/contratos';
import { SemGravacao } from '@rag/modelo';
import { describe, expect, test, vi } from 'vitest';
import { agenteFalso, pedir, PERCURSO, subir } from './apoio.ts';

const PERGUNTA = 'Qual a garantia das lixeiras?';

/** Lê o corpo SSE inteiro. */
function lerFluxo(corpo: string): { tipo: string; dados: unknown }[] {
  return corpo.trim().split('\n\n').map((bloco) => {
    const [tipo, dados] = bloco.split('\n');
    return { tipo: tipo!.replace('event: ', ''), dados: JSON.parse(dados!.replace('data: ', '')) };
  });
}

describe('perguntas por SSE', () => {
  test('manda um evento por etapa, no contrato, e avisa o fim', async () => {
    const resposta = await (await subir()).inject(pedir(PERGUNTA));
    expect(resposta.headers['content-type']).toContain('text/event-stream');
    const fluxo = lerFluxo(resposta.body);
    expect(fluxo.map(({ tipo }) => tipo)).toEqual(['etapa', 'etapa', 'etapa', 'etapa', 'etapa', 'fim']);
    expect(fluxo.slice(0, -1).map(({ dados }) => Evento.parse(dados))).toEqual(PERCURSO);
  });

  test('erro no meio do percurso vira evento de erro', async () => {
    const servidor = await subir({ agente: agenteFalso([PERCURSO[0]!, new SemGravacao()]) });
    const fluxo = lerFluxo((await servidor.inject(pedir(PERGUNTA))).body);
    expect(fluxo.map(({ tipo }) => tipo)).toEqual(['etapa', 'erro']);
    expect(Problema.parse(fluxo[1]!.dados)).toMatchObject({ status: 422, title: 'Pergunta sem resposta gravada' });
  });

  test('erro inesperado não mostra detalhe interno', async () => {
    const erros = vi.spyOn(console, 'error').mockImplementation(() => {});
    const servidor = await subir({ agente: agenteFalso([new Error('senha do banco')]) });
    const resposta = await servidor.inject(pedir(PERGUNTA));
    expect(resposta.statusCode).toBe(500);
    expect(resposta.body).not.toContain('senha');
    expect(erros).toHaveBeenCalledOnce();
    erros.mockRestore();
  });
});

describe('recusas em problem+json', () => {
  async function conferir(resposta: { statusCode: number; headers: Record<string, unknown>; json: () => unknown }, status: number, title: string) {
    expect(resposta.headers['content-type']).toContain('application/problem+json');
    expect(Problema.parse(resposta.json())).toMatchObject({ status, title });
    expect(resposta.statusCode).toBe(status);
  }

  test('pergunta curta demais', async () => conferir(await (await subir()).inject(pedir('oi')), 400, 'Pergunta inválida'));
  test('endereço que não existe', async () => conferir(await (await subir()).inject('/api/nada'), 404, 'Não encontrado'));
  test('corpo grande demais', async () => conferir(await (await subir()).inject(pedir('a'.repeat(11_000))), 413, 'Pedido grande demais'));
  test('origem de outro site', async () => conferir(await (await subir()).inject(pedir(PERGUNTA, { origin: 'https://outro.exemplo' })), 403, 'Origem não aceita'));
  test('domínio apontado para o endereço local', async () => {
    const servidor = await subir();
    conferir(await servidor.inject(pedir(PERGUNTA, { host: 'outro.exemplo' })), 403, 'Origem não aceita');
    conferir(await servidor.inject({ url: '/api/editais', headers: { host: 'outro.exemplo' } }), 403, 'Origem não aceita');
  });

  test('passa do limite por minuto', async () => {
    const agente = agenteFalso();
    const servidor = await subir({ agente, limitePorMinuto: 2 });
    for (let vez = 0; vez < 2; vez++) expect((await servidor.inject(pedir(PERGUNTA))).statusCode).toBe(200);
    await conferir(await servidor.inject(pedir(PERGUNTA)), 429, 'Muitas perguntas seguidas');
    expect(agente.perguntas).toHaveLength(2);
    expect((await servidor.inject('/api/saude')).statusCode).toBe(200);
  });

  test('gasta o orçamento do dia e recusa a pergunta seguinte', async () => {
    const servidor = await subir({ orcamentoDiario: 2000 });
    expect((await servidor.inject(pedir(PERGUNTA))).statusCode).toBe(200);
    await conferir(await servidor.inject(pedir(PERGUNTA)), 429, 'Orçamento do dia esgotado');
  });
});

describe('outras rotas', () => {
  test('saúde diz o modo, e acusa o banco fora do ar', async () => {
    expect((await (await subir()).inject('/api/saude')).json()).toMatchObject({ modo: 'demonstracao', banco: 'PGlite' });
    const erros = vi.spyOn(console, 'error').mockImplementation(() => {});
    const quebrado = { conferir: () => Promise.reject(new Error('caiu')) } as never;
    expect((await (await subir({ acervo: quebrado })).inject('/api/saude')).statusCode).toBe(503);
    erros.mockRestore();
  });

  test('página do edital, e 404 para a que não existe', async () => {
    const servidor = await subir();
    expect((await servidor.inject('/api/editais/araruna-49-2026/paginas/32')).json()).toEqual({ texto: 'Texto da página 32' });
    for (const numero of ['99', '0', '1.5', 'abc']) expect((await servidor.inject(`/api/editais/araruna-49-2026/paginas/${numero}`)).statusCode, numero).toBe(404);
  });

  test('métricas somam tempo, tokens e custo por etapa', async () => {
    const servidor = await subir();
    await servidor.inject(pedir(PERGUNTA));
    const texto = (await servidor.inject('/metrics')).body;
    expect(texto).toContain('rag_tokens_total{etapa="responder",tipo="entrada"} 1200');
    expect(texto).toContain('rag_etapa_segundos_count{etapa="avaliar"} 1');
    expect(texto).toContain('rag_respostas_total{desfecho="respondida"} 1');
    expect(Number(/rag_custo_ilustrativo_dolares_total\{etapa="responder"\} (\S+)/.exec(texto)![1])).toBeCloseTo(0.000144);
    expect(texto).toContain('http_pedido_segundos_count{metodo="POST",rota="/api/perguntas",status="200"} 1');
  });

  test('as séries do alerta e do painel já nascem com zero', async () => {
    const texto = (await (await subir()).inject('/metrics')).body;
    expect(texto).toContain('http_pedido_segundos_count{metodo="POST",rota="/api/perguntas",status="429"} 0');
    expect(texto).toContain('rag_respostas_total{desfecho="recusada"} 0');
    expect(texto).toContain('rag_buscas_na_web_total{resultado="falha"} 0');
  });

  test('toda resposta leva os cabeçalhos de proteção', async () => {
    const { headers } = await (await subir()).inject('/api/nada');
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['x-content-type-options']).toBe('nosniff');
  });
});
