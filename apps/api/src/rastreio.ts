import { randomBytes } from 'node:crypto';
import type { Evento } from '@rag/contratos';
import type { Config } from './config.ts';

/** Etapa concluída e a hora em que terminou. */
export interface Passo {
  evento: Evento;
  fim: number;
}

export interface Rastreio {
  enviar(pergunta: string, passos: Passo[]): Promise<void>;
}

/** Manda cada pergunta como um traço ao Langfuse, com uma linha por etapa, pelo formato OTLP em JSON. */
export function criarRastreio({ url, publica, secreta }: NonNullable<Config['langfuse']>, modelo: string, buscar: typeof fetch = fetch): Rastreio {
  const authorization = `Basic ${Buffer.from(`${publica}:${secreta}`).toString('base64')}`;
  return {
    async enviar(pergunta, passos) {
      const traceId = randomBytes(16).toString('hex');
      const raiz = randomBytes(8).toString('hex');
      const [primeiro, ultimo] = [passos[0], passos.at(-1)];
      if (!primeiro || !ultimo) return;
      const resposta = ultimo.evento.etapa === 'conferir' ? ultimo.evento.resposta.frases.map((frase) => frase.texto).join(' ') : '';
      const spans = [
        montarLinha({ traceId, spanId: raiz, name: 'pergunta', inicio: primeiro.fim - primeiro.evento.ms, fim: ultimo.fim, atributos: { 'langfuse.trace.input': pergunta, 'langfuse.trace.output': resposta } }),
        ...passos.map(({ evento, fim }) =>
          montarLinha({ traceId, spanId: randomBytes(8).toString('hex'), parentSpanId: raiz, name: evento.etapa, inicio: fim - evento.ms, fim, atributos: { volta: evento.volta, ...descreverModelo(evento, modelo) } }),
        ),
      ];
      const corpo = { resourceSpans: [{ resource: { attributes: listar({ 'service.name': 'rag-corretivo' }) }, scopeSpans: [{ scope: { name: 'rag-corretivo' }, spans }] }] };
      try {
        const recebido = await buscar(`${url}/api/public/otel/v1/traces`, { method: 'POST', headers: { authorization, 'content-type': 'application/json' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(5000) });
        if (!recebido.ok) throw new Error(`status ${recebido.status}`);
      } catch (erro) {
        // Rastreio fora do ar não pode atrapalhar quem perguntou.
        console.error('O Langfuse não recebeu o traço:', (erro as Error).message);
      }
    },
  };
}

function descreverModelo({ tokens }: Evento, modelo: string): Atributos {
  if (tokens.entrada === 0) return {};
  return { 'langfuse.observation.type': 'generation', 'gen_ai.request.model': modelo, 'gen_ai.usage.input_tokens': tokens.entrada, 'gen_ai.usage.output_tokens': tokens.saida };
}

type Atributos = Record<string, string | number>;

function montarLinha({ inicio, fim, atributos, ...linha }: { traceId: string; spanId: string; parentSpanId?: string; name: string; inicio: number; fim: number; atributos: Atributos }) {
  return { ...linha, kind: 1, startTimeUnixNano: `${Math.round(inicio)}000000`, endTimeUnixNano: `${Math.round(fim)}000000`, attributes: listar(atributos) };
}

function listar(atributos: Atributos) {
  return Object.entries(atributos).map(([key, valor]) => ({ key, value: typeof valor === 'number' ? { intValue: valor } : { stringValue: valor } }));
}
