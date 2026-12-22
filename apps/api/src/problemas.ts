import type { Problema } from '@rag/contratos';
import { ErroExplicado, SemGravacao } from '@rag/modelo';
import type { FastifyReply } from 'fastify';
import { ZodError } from 'zod';
import { OrcamentoEsgotado } from './orcamento.ts';

/** Traduz qualquer erro para o formato da RFC 9457. O que não é conhecido sai sem detalhe interno. */
export function descreverErro(erro: unknown): Problema {
  if (erro instanceof ZodError) return montar(400, 'Pergunta inválida', erro.issues.map((item) => item.message).join(' '));
  if (erro instanceof OrcamentoEsgotado) return montar(429, 'Orçamento do dia esgotado', erro.message);
  if (erro instanceof SemGravacao) return montar(422, 'Pergunta sem resposta gravada', erro.message);
  if (erro instanceof ErroExplicado) return montar(503, 'O modelo não respondeu', erro.message);
  const status = (erro as { statusCode?: number }).statusCode;
  if (status === 429) return montar(429, 'Muitas perguntas seguidas', 'O limite por minuto foi atingido. Espere um minuto e tente de novo.');
  if (status === 413) return montar(413, 'Pedido grande demais', 'O corpo do pedido passa de 10 KB.');
  if (status && status >= 400 && status < 500) return montar(status, 'Pedido inválido', 'Confira o endereço e o corpo do pedido.');
  return montar(500, 'Erro interno', 'Algo falhou na API. O detalhe está no terminal.');
}

export function montar(status: number, title: string, detail: string): Problema {
  return { type: 'about:blank', title, status, detail };
}

export function enviarProblema(reply: FastifyReply, problema: Problema): FastifyReply {
  return reply.code(problema.status).type('application/problem+json; charset=utf-8').send(JSON.stringify(problema));
}
