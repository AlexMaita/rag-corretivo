import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { drizzle as drizzleComPg } from 'drizzle-orm/node-postgres';
import { migrate as migrarPg } from 'drizzle-orm/node-postgres/migrator';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzleComPglite } from 'drizzle-orm/pglite';
import { migrate as migrarPglite } from 'drizzle-orm/pglite/migrator';
import { Pool } from 'pg';

const MIGRACOES = { migrationsFolder: fileURLToPath(new URL('../migracoes', import.meta.url)) };

export type Banco = PgDatabase<PgQueryResultHKT>;

export interface Conexao {
  banco: Banco;
  motor: 'PGlite' | 'PostgreSQL';
  fechar(): Promise<void>;
}

/** PostgreSQL compilado para WebAssembly, dentro do próprio processo. Some quando o processo termina. */
export async function abrirPglite(): Promise<Conexao> {
  const cliente = new PGlite({ extensions: { vector } });
  const banco = drizzleComPglite(cliente);
  await migrarPglite(banco, MIGRACOES);
  return { banco, motor: 'PGlite', fechar: () => cliente.close() };
}

/** PostgreSQL de verdade, com as mesmas migrações. */
export async function abrirPostgres(url: string): Promise<Conexao> {
  const conexoes = new Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 5000 });
  // Sem isto, a queda do servidor derruba o processo. O próximo pedido ao banco devolve o erro.
  conexoes.on('error', (erro) => console.error('Conexão com o PostgreSQL perdida:', erro.message));
  const banco = drizzleComPg(conexoes);
  await migrarPg(banco, MIGRACOES);
  return { banco, motor: 'PostgreSQL', fechar: () => conexoes.end() };
}
