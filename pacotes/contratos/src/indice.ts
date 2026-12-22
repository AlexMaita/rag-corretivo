import { z } from 'zod';

/** Formatos que passam entre o agente, a API, o MCP e a tela. */

export const Pergunta = z.object({
  pergunta: z.string().trim().min(8, 'Escreva uma pergunta com pelo menos 8 letras.').max(400, 'A pergunta passa de 400 letras. Resuma.'),
});

const base = { numero: z.number().int().positive(), titulo: z.string(), endereco: z.url(), texto: z.string() };

export const FonteEdital = z.object({
  ...base,
  tipo: z.literal('edital'),
  edital: z.string(),
  pagina: z.number().int().positive(),
  secao: z.string(),
  /** Posições do trecho dentro do texto da página. */
  inicio: z.number().int(),
  fim: z.number().int(),
  publicadoEm: z.string(),
});

export const FonteWeb = z.object({
  ...base,
  tipo: z.literal('web'),
  coletadoEm: z.string(),
  validoAte: z.string(),
});

export const Fonte = z.discriminatedUnion('tipo', [FonteEdital, FonteWeb]);

export const Uso = z.object({ entrada: z.number(), saida: z.number() });

const etapa = { volta: z.number().int(), ms: z.number(), tokens: Uso };

export const Frase = z.object({ texto: z.string(), fontes: z.array(z.number().int()) });
export const FraseRetida = z.object({ texto: z.string(), motivo: z.string() });

/** Linha da lista de fontes. Trechos da mesma página do edital, ou do mesmo endereço, viram uma linha só. */
export const Referencia = z.object({ numeros: z.array(z.number().int()), titulo: z.string(), detalhe: z.string(), endereco: z.url() });

export const Desfecho = z.enum(['respondida', 'parcial', 'nao-encontrada', 'recusada']);

export const Resposta = z.object({
  desfecho: Desfecho,
  frases: z.array(Frase),
  retidas: z.array(FraseRetida),
  /** Só os trechos citados, na ordem em que a resposta cita. */
  fontes: z.array(Fonte),
  referencias: z.array(Referencia),
  avisos: z.array(z.string()),
});

/** Um evento por etapa concluída do grafo, na ordem em que acontecem. */
export const Evento = z.discriminatedUnion('etapa', [
  z.object({ ...etapa, etapa: z.literal('triar'), conselho: z.boolean(), edital: z.string().nullable(), foraDoCorpus: z.string().nullable() }),
  z.object({ ...etapa, etapa: z.literal('recuperar'), achados: z.array(z.object({ fonte: Fonte, semelhanca: z.number() })) }),
  z.object({ ...etapa, etapa: z.literal('avaliar'), basta: z.boolean(), motivo: z.string(), procurar: z.array(z.string()), regra: z.string().nullable() }),
  z.object({
    ...etapa,
    etapa: z.literal('buscar-na-web'),
    provedor: z.string(),
    paginas: z.array(z.object({ titulo: z.string(), endereco: z.string(), trechos: z.number() })),
    falhas: z.array(z.string()),
  }),
  z.object({ ...etapa, etapa: z.literal('responder'), frases: z.array(Frase) }),
  z.object({ ...etapa, etapa: z.literal('conferir'), resposta: Resposta }),
]);

/** Erro no formato problem+json (RFC 9457). */
export const Problema = z.object({ type: z.string(), title: z.string(), status: z.number(), detail: z.string() });

export const Edital = z.object({
  id: z.string(),
  municipio: z.string(),
  pregao: z.string(),
  assunto: z.string(),
  publicadoEm: z.string(),
  endereco: z.url(),
  paginas: z.number().int(),
});

export const Grupo = z.enum(['edital', 'web', 'sem-resposta', 'conselho']);

export const CasoAvaliado = z.object({
  id: z.string(),
  grupo: Grupo,
  pergunta: z.string(),
  acertou: z.boolean(),
  /** Nulo quando a pergunta não pede citação. */
  citacaoCerta: z.boolean().nullable(),
  esperado: z.string(),
  resposta: Resposta,
  caminho: z.array(z.string()),
  observacao: z.string(),
});

export const Avaliacao = z.object({
  conjunto: z.enum(['ajuste', 'prova']),
  modelo: z.string(),
  rodadaEm: z.string(),
  casos: z.array(CasoAvaliado),
});

export type Fonte = z.infer<typeof Fonte>;
export type FonteEdital = z.infer<typeof FonteEdital>;
export type FonteWeb = z.infer<typeof FonteWeb>;
export type Uso = z.infer<typeof Uso>;
export type Frase = z.infer<typeof Frase>;
export type FraseRetida = z.infer<typeof FraseRetida>;
export type Referencia = z.infer<typeof Referencia>;
export type Desfecho = z.infer<typeof Desfecho>;
export type Resposta = z.infer<typeof Resposta>;
export type Evento = z.infer<typeof Evento>;
export type Problema = z.infer<typeof Problema>;
export type Edital = z.infer<typeof Edital>;
export type Grupo = z.infer<typeof Grupo>;
export type CasoAvaliado = z.infer<typeof CasoAvaliado>;
export type Avaliacao = z.infer<typeof Avaliacao>;
