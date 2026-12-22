import type { Edital, TrechoComVetor } from '@rag/corpus';
import { and, eq, getTableColumns, notInArray, type SQL, sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import type { Banco } from './conexao.ts';
import { editais, paginas, trechosDeEdital } from './esquema.ts';

const LOTE = 100;

/** Grava um edital inteiro. Rodar de novo atualiza as mesmas linhas e apaga o trecho que deixou de existir. */
export async function ingerirEdital(banco: Banco, edital: Edital, trechos: TrechoComVetor[]): Promise<void> {
  const { id, municipio, orgao, pregao, assunto, objeto, publicadoEm, pagina: endereco, arquivo } = edital;
  await banco.transaction(async (transacao) => {
    await transacao
      .insert(editais)
      .values({ id, municipio, orgao, pregao, assunto, objeto, publicadoEm, endereco, arquivo })
      .onConflictDoUpdate({ target: editais.id, set: valoresNovos(editais) });
    await transacao
      .insert(paginas)
      .values(edital.paginas.map((texto, indice) => ({ edital: id, numero: indice + 1, texto })))
      .onConflictDoUpdate({ target: [paginas.edital, paginas.numero], set: valoresNovos(paginas) });
    for (let inicio = 0; inicio < trechos.length; inicio += LOTE) {
      await transacao
        .insert(trechosDeEdital)
        .values(trechos.slice(inicio, inicio + LOTE))
        .onConflictDoUpdate({ target: trechosDeEdital.id, set: valoresNovos(trechosDeEdital) });
    }
    await transacao
      .delete(trechosDeEdital)
      .where(and(eq(trechosDeEdital.edital, id), notInArray(trechosDeEdital.id, trechos.map((trecho) => trecho.id))));
  });
}

/** Em conflito, toda coluna recebe o valor que se tentou inserir. A que o banco calcula fica de fora. */
export function valoresNovos(tabela: PgTable): Record<string, SQL> {
  const colunas = Object.entries(getTableColumns(tabela)).filter(([, coluna]) => !coluna.generated);
  return Object.fromEntries(colunas.map(([nome, coluna]) => [nome, sql.raw(`excluded."${coluna.name}"`)]));
}
