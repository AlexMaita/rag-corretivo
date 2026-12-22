import { readFileSync } from 'node:fs';
import { Grupo } from '@rag/contratos';
import { z } from 'zod';

export const Caso = z.object({
  id: z.string(),
  grupo: Grupo,
  pergunta: z.string(),
  /** Resposta esperada, escrita para quem lê a tela. */
  esperado: z.string(),
  /** O que precisa aparecer na resposta. "a|b" aceita qualquer um dos dois. */
  valores: z.array(z.string()).default([]),
  edital: z.string().optional(),
  /** Páginas do edital que trazem a resposta. */
  paginas: z.array(z.number()).default([]),
});

export type Caso = z.infer<typeof Caso>;
export type Conjunto = 'ajuste' | 'prova';

export function lerCasos(conjunto: Conjunto): Caso[] {
  return z.array(Caso).parse(JSON.parse(readFileSync(new URL(`../casos/${conjunto}.json`, import.meta.url), 'utf8')));
}
