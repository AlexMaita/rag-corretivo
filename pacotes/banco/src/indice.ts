import { lerEditais, lerTrechos } from '@rag/corpus';
import { Acervo } from './acervo.ts';
import { abrirPglite, abrirPostgres, type Conexao } from './conexao.ts';
import { ingerirEdital } from './ingerir.ts';

export { type Achado, type AchadoDaWeb, type AchadoDeEdital, Acervo, type Consulta, type TrechoDaWeb } from './acervo.ts';
export { abrirPglite, abrirPostgres, type Conexao } from './conexao.ts';
export { ingerirEdital } from './ingerir.ts';

/** Abre o banco, aplica as migrações e grava os editais. Sem endereço, usa o PGlite em memória. */
export async function prepararAcervo(url: string | undefined): Promise<Conexao & { acervo: Acervo }> {
  const conexao = url ? await abrirPostgres(url) : await abrirPglite();
  for (const edital of lerEditais()) await ingerirEdital(conexao.banco, edital, lerTrechos(edital));
  return { ...conexao, acervo: new Acervo(conexao.banco) };
}
