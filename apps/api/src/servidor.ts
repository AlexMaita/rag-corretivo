import { Readable } from 'node:stream';
import { setTimeout as dormir } from 'node:timers/promises';
import type { Agente } from '@rag/agente';
import { type Avaliacao, type Evento, Pergunta } from '@rag/contratos';
import { PRECO_ILUSTRATIVO } from '@rag/agente';
import limitar from '@fastify/rate-limit';
import arquivos from '@fastify/static';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Exemplo } from './exemplos.ts';
import { criarMcp } from './mcp.ts';
import type { Metricas } from './metricas.ts';
import type { Montagem } from './montar.ts';
import { descreverErro, enviarProblema, montar } from './problemas.ts';
import { proteger } from './seguranca.ts';

export interface Partes extends Pick<Montagem, 'acervo' | 'editais' | 'situacao'> {
  /** Agente já medido por observar(). */
  agente: Agente;
  metricas: Metricas;
  exemplos: Exemplo[];
  avaliacao: Avaliacao | null;
  limitePorMinuto: number;
  /** Teto da pausa entre os eventos da demonstração, para o percurso aparecer passo a passo. */
  pausaMaximaMs: number;
  /** Pasta do Angular compilado. */
  tela: string | null;
}

export async function criarServidor(partes: Partes): Promise<FastifyInstance> {
  const { acervo, agente, metricas, editais, situacao, tela } = partes;
  const servidor = Fastify({ bodyLimit: 10_240 });
  proteger(servidor);
  servidor.addHook('onResponse', async (request, reply) => metricas.anotarPedido(request.method, request.routeOptions.url ?? 'desconhecida', reply.statusCode, reply.elapsedTime));
  servidor.setErrorHandler((erro, _request, reply) => {
    const problema = descreverErro(erro);
    if (problema.status >= 500) console.error(erro);
    return enviarProblema(reply, problema);
  });
  servidor.setNotFoundHandler((_request, reply) => enviarProblema(reply, montar(404, 'Não encontrado', 'Este endereço não existe.')));

  await servidor.register(limitar, { global: false });
  // Tela e MCP dividem a mesma contagem.
  const limite = { config: { rateLimit: { max: partes.limitePorMinuto, timeWindow: '1 minute', groupId: 'perguntas' } } };

  servidor.post('/api/perguntas', limite, async (request, reply) => {
    const { pergunta } = Pergunta.parse(request.body);
    const eventos = agente.perguntar(pergunta);
    // Espera a primeira etapa antes de abrir o fluxo: orçamento esgotado ainda pode responder com o status certo.
    const primeiro = await eventos.next();
    return reply.type('text/event-stream; charset=utf-8').header('cache-control', 'no-store').send(Readable.from(transmitir(primeiro, eventos, partes.pausaMaximaMs)));
  });

  servidor.post('/mcp', limite, async (request, reply) => {
    // Sem sessão: cada pedido monta e descarta o seu servidor.
    const transporte = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    const mcp = criarMcp(agente);
    reply.raw.on('close', () => void mcp.close());
    await mcp.connect(transporte);
    reply.hijack();
    await transporte.handleRequest(request.raw, reply.raw, request.body);
  });

  servidor.get('/api/saude', async (_request, reply) => {
    try {
      await acervo.conferir();
      return { ...situacao, precoPorMilhao: PRECO_ILUSTRATIVO };
    } catch (erro) {
      console.error(erro);
      return enviarProblema(reply, montar(503, 'Banco fora do ar', 'A API está de pé, mas não consegue consultar o banco.'));
    }
  });
  servidor.get('/metrics', async (_request, reply) => reply.type(metricas.registro.contentType).send(await metricas.registro.metrics()));

  servidor.get('/api/editais', async () => editais);
  servidor.get<{ Params: { id: string; numero: string } }>('/api/editais/:id/paginas/:numero', async (request, reply) => {
    const numero = Number(request.params.numero);
    const texto = Number.isInteger(numero) && numero > 0 && numero < 10_000 ? await acervo.lerPagina(request.params.id, numero) : null;
    return texto === null ? reply.callNotFound() : { texto };
  });
  servidor.get('/api/exemplos', async () => partes.exemplos);
  servidor.get('/api/avaliacao', async (_request, reply) => partes.avaliacao ?? reply.callNotFound());

  if (tela) {
    await servidor.register(arquivos, { root: tela, cacheControl: false });
    // Endereço da segunda tela. O roteador do Angular decide o que mostrar.
    servidor.get('/avaliacao', async (_request, reply) => reply.sendFile('index.html'));
  }
  return servidor;
}

/** Um evento SSE por etapa. Erro no meio do caminho vira evento, porque o status já foi enviado. */
async function* transmitir(primeiro: IteratorResult<Evento>, eventos: AsyncGenerator<Evento>, pausaMaximaMs: number): AsyncGenerator<string> {
  try {
    for (let atual = primeiro; !atual.done; atual = await eventos.next()) {
      if (pausaMaximaMs > 0) await dormir(Math.min(atual.value.ms, pausaMaximaMs));
      yield escrever('etapa', atual.value);
    }
    yield escrever('fim', {});
  } catch (erro) {
    const problema = descreverErro(erro);
    if (problema.status >= 500) console.error(erro);
    yield escrever('erro', problema);
  } finally {
    // Se a pessoa fechou a página, o grafo para na etapa em que está.
    await eventos.return(undefined);
  }
}

function escrever(tipo: string, dados: object): string {
  return `event: ${tipo}\ndata: ${JSON.stringify(dados)}\n\n`;
}
