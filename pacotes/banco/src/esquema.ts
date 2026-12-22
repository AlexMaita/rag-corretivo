import { sql } from 'drizzle-orm';
import { customType, date, foreignKey, integer, pgTable, primaryKey, text, timestamp, vector } from 'drizzle-orm/pg-core';

const DIMENSOES = 768;

/** Palavras do texto já reduzidas ao radical. O próprio banco preenche. */
const palavras = customType<{ data: string }>({ dataType: () => 'tsvector' });

/** Editais oficiais. Só a ingestão escreve aqui. */
export const editais = pgTable('editais', {
  id: text().primaryKey(),
  municipio: text().notNull(),
  orgao: text().notNull(),
  pregao: text().notNull(),
  assunto: text().notNull(),
  objeto: text().notNull(),
  publicadoEm: date('publicado_em').notNull(),
  endereco: text().notNull(),
  arquivo: text().notNull(),
});

export const paginas = pgTable(
  'paginas',
  {
    edital: text().notNull().references(() => editais.id, { onDelete: 'cascade' }),
    numero: integer().notNull(),
    texto: text().notNull(),
  },
  (tabela) => [primaryKey({ columns: [tabela.edital, tabela.numero] })],
);

export const trechosDeEdital = pgTable(
  'trechos_de_edital',
  {
    id: text().primaryKey(),
    edital: text().notNull(),
    pagina: integer().notNull(),
    inicio: integer().notNull(),
    fim: integer().notNull(),
    secao: text().notNull(),
    texto: text().notNull(),
    palavras: palavras().generatedAlwaysAs(sql`to_tsvector('portuguese', secao || ' ' || texto)`),
    vetor: vector({ dimensions: DIMENSOES }).notNull(),
  },
  (tabela) => [foreignKey({ columns: [tabela.edital, tabela.pagina], foreignColumns: [paginas.edital, paginas.numero] }).onDelete('cascade')],
);

/** O que veio da web, com prazo. Trecho vencido continua na tabela, mas a busca não o vê. */
export const trechosDaWeb = pgTable('trechos_da_web', {
  id: text().primaryKey(),
  termo: text().notNull(),
  titulo: text().notNull(),
  endereco: text().notNull(),
  texto: text().notNull(),
  palavras: palavras().generatedAlwaysAs(sql`to_tsvector('portuguese', titulo || ' ' || texto)`),
  coletadoEm: timestamp('coletado_em', { withTimezone: true }).notNull(),
  validoAte: timestamp('valido_ate', { withTimezone: true }).notNull(),
  vetor: vector({ dimensions: DIMENSOES }).notNull(),
});
