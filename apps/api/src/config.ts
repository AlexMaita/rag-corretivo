import { lerServico, type Servico } from '@rag/modelo';
import { z } from 'zod';

const opcional = z.string().optional().transform((valor) => valor || undefined);

const Ambiente = z.object({
  PORTA_DA_TELA: z.coerce.number().int().default(4221),
  ENDERECO: z.string().default('127.0.0.1'),
  BANCO_URL: opcional,
  SERPER_API_KEY: opcional,
  LIMITE_POR_MINUTO: z.coerce.number().int().positive().default(20),
  /** Zero desliga o orçamento. */
  ORCAMENTO_DIARIO_DE_TOKENS: z.coerce.number().int().min(0).default(0),
  LANGFUSE_BASE_URL: opcional,
  LANGFUSE_PUBLIC_KEY: opcional,
  LANGFUSE_SECRET_KEY: opcional,
});

export interface Config {
  porta: number;
  endereco: string;
  bancoUrl: string | undefined;
  serperChave: string | undefined;
  limitePorMinuto: number;
  orcamentoDiario: number;
  langfuse: { url: string; publica: string; secreta: string } | null;
  /** Null quando a API deve usar as respostas gravadas. */
  servico: Servico | null;
}

/** Linha do .env sem valor conta como ausente. */
export function lerConfig(env: NodeJS.ProcessEnv): Config {
  const lido = Ambiente.parse(Object.fromEntries(Object.entries(env).filter(([, valor]) => valor !== '')));
  const { LANGFUSE_BASE_URL: url, LANGFUSE_PUBLIC_KEY: publica, LANGFUSE_SECRET_KEY: secreta } = lido;
  return {
    porta: lido.PORTA_DA_TELA,
    endereco: lido.ENDERECO,
    bancoUrl: lido.BANCO_URL,
    serperChave: lido.SERPER_API_KEY,
    limitePorMinuto: lido.LIMITE_POR_MINUTO,
    orcamentoDiario: lido.ORCAMENTO_DIARIO_DE_TOKENS,
    langfuse: url && publica && secreta ? { url, publica, secreta } : null,
    servico: lerServico(env),
  };
}
