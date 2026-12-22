import type { FastifyInstance } from 'fastify';
import { enviarProblema, montar } from './problemas.ts';

const CABECALHOS = {
  'content-security-policy': "default-src 'self'; base-uri 'self'; object-src 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
};
const NOMES_LOCAIS = ['127.0.0.1', 'localhost'];

/**
 * Cabeçalhos em toda resposta e conferência de origem em todo pedido. Outro site aberto no navegador não consegue usar a
 * API: o Origin seria dele, e um domínio apontado para 127.0.0.1 chegaria com outro Host.
 */
export function proteger(servidor: FastifyInstance): void {
  servidor.addHook('onRequest', async (request, reply) => {
    reply.headers(CABECALHOS);
    // O Prometheus do compose chega pelo nome do container.
    if (request.url === '/metrics') return;
    const { host = '', origin } = request.headers;
    const hostLocal = NOMES_LOCAIS.includes(host.replace(/:\d+$/, ''));
    if (!hostLocal || (origin && origin !== `http://${host}`)) {
      return enviarProblema(reply, montar(403, 'Origem não aceita', 'Esta API só atende a própria tela, em 127.0.0.1 ou localhost.'));
    }
  });
}
