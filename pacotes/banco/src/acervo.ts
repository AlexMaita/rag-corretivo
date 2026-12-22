import { and, asc, cosineDistance, desc, eq, gt, type SQL, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import type { Banco } from './conexao.ts';
import { editais, paginas, trechosDaWeb, trechosDeEdital } from './esquema.ts';
import { fundir } from './fusao.ts';
import { valoresNovos } from './ingerir.ts';

/** Quantos trechos cada tabela põe na disputa, por critério. */
const CANDIDATOS = 20;

interface AchadoComum {
  id: string;
  texto: string;
  endereco: string;
  semelhanca: number;
}

export interface AchadoDeEdital extends AchadoComum {
  tipo: 'edital';
  edital: string;
  municipio: string;
  pregao: string;
  assunto: string;
  publicadoEm: string;
  pagina: number;
  secao: string;
  inicio: number;
  fim: number;
}

export interface AchadoDaWeb extends AchadoComum {
  tipo: 'web';
  titulo: string;
  coletadoEm: Date;
  validoAte: Date;
}

export type Achado = AchadoDeEdital | AchadoDaWeb;

export type TrechoDaWeb = typeof trechosDaWeb.$inferInsert;

export interface Consulta {
  /** A pergunta como foi escrita e o vetor dela. */
  texto: string;
  vetor: number[];
  /** Limita a busca a um edital quando a pergunta diz qual é. A web nunca é filtrada por ele. */
  edital: string | null;
  agora: Date;
  limite: number;
  /** Vagas que só a web pode ocupar, se tiver com quê. */
  vagasDaWeb?: number;
}

/** Tudo o que o resto do sistema pede ao banco. */
export class Acervo {
  readonly #banco: Banco;

  constructor(banco: Banco) {
    this.#banco = banco;
  }

  /** Junta a busca por significado e a busca por palavras, nas duas tabelas. O que venceu na web fica de fora. */
  async buscar(consulta: Consulta): Promise<Achado[]> {
    const porVetor = await this.#candidatos(consulta, 'vetor');
    const porPalavras = await this.#candidatos(consulta, 'palavras');
    const emOrdem = fundir([porVetor, porPalavras]);
    const escolhidos = new Set(emOrdem.filter(({ tipo }) => tipo === 'web').slice(0, consulta.vagasDaWeb ?? 0));
    for (const achado of emOrdem) if (escolhidos.size < consulta.limite) escolhidos.add(achado);
    return emOrdem.filter((achado) => escolhidos.has(achado)).map(({ pontos: _, ...achado }) => achado as Achado);
  }

  async #candidatos({ vetor, texto, edital, agora }: Consulta, criterio: 'vetor' | 'palavras'): Promise<(Achado & { pontos: number })[]> {
    // Basta uma palavra em comum: com todas obrigatórias, pergunta em frase inteira quase nunca acharia nada.
    const palavras = sql`replace(plainto_tsquery('portuguese', ${texto})::text, '&', '|')::tsquery`;
    const pontuar = (tabela: typeof trechosDeEdital | typeof trechosDaWeb) =>
      criterio === 'vetor' ? semelhanca(tabela.vetor, vetor) : sql<number>`ts_rank_cd(${tabela.palavras}, ${palavras})`;
    const combina = (coluna: PgColumn) => (criterio === 'palavras' ? sql`${coluna} @@ ${palavras}` : undefined);

    const deEdital = await this.#banco
      .select({
        id: trechosDeEdital.id,
        texto: trechosDeEdital.texto,
        endereco: editais.endereco,
        semelhanca: semelhanca(trechosDeEdital.vetor, vetor),
        pontos: pontuar(trechosDeEdital),
        edital: trechosDeEdital.edital,
        municipio: editais.municipio,
        pregao: editais.pregao,
        assunto: editais.assunto,
        publicadoEm: editais.publicadoEm,
        pagina: trechosDeEdital.pagina,
        secao: trechosDeEdital.secao,
        inicio: trechosDeEdital.inicio,
        fim: trechosDeEdital.fim,
      })
      .from(trechosDeEdital)
      .innerJoin(editais, eq(editais.id, trechosDeEdital.edital))
      .where(and(edital ? eq(trechosDeEdital.edital, edital) : undefined, combina(trechosDeEdital.palavras)))
      .orderBy(desc(pontuar(trechosDeEdital)), desempate(trechosDeEdital.id))
      .limit(CANDIDATOS);
    const daWeb = await this.#banco
      .select({
        id: trechosDaWeb.id,
        texto: trechosDaWeb.texto,
        endereco: trechosDaWeb.endereco,
        semelhanca: semelhanca(trechosDaWeb.vetor, vetor),
        pontos: pontuar(trechosDaWeb),
        titulo: trechosDaWeb.titulo,
        coletadoEm: trechosDaWeb.coletadoEm,
        validoAte: trechosDaWeb.validoAte,
      })
      .from(trechosDaWeb)
      .where(and(gt(trechosDaWeb.validoAte, agora), combina(trechosDaWeb.palavras)))
      .orderBy(desc(pontuar(trechosDaWeb)), desempate(trechosDaWeb.id))
      .limit(CANDIDATOS);
    return [...deEdital.map((achado) => ({ tipo: 'edital' as const, ...achado })), ...daWeb.map((achado) => ({ tipo: 'web' as const, ...achado }))].sort((a, b) => b.pontos - a.pontos);
  }

  /** Coletar a mesma página de novo renova o texto e o prazo. */
  async guardarDaWeb(trechos: TrechoDaWeb[]): Promise<void> {
    if (trechos.length === 0) return;
    await this.#banco.insert(trechosDaWeb).values(trechos).onConflictDoUpdate({ target: trechosDaWeb.id, set: valoresNovos(trechosDaWeb) });
  }

  /** Volta o banco ao estado inicial, só com os editais. */
  async esvaziarWeb(): Promise<void> {
    await this.#banco.delete(trechosDaWeb);
  }

  async lerPagina(edital: string, numero: number): Promise<string | null> {
    const [pagina] = await this.#banco.select({ texto: paginas.texto }).from(paginas).where(and(eq(paginas.edital, edital), eq(paginas.numero, numero)));
    return pagina?.texto ?? null;
  }

  async listarEditais() {
    return this.#banco
      .select({
        id: editais.id,
        municipio: editais.municipio,
        pregao: editais.pregao,
        assunto: editais.assunto,
        publicadoEm: editais.publicadoEm,
        endereco: editais.endereco,
        paginas: sql<number>`(select count(*)::int from ${paginas} where ${paginas.edital} = ${editais.id})`,
      })
      .from(editais)
      .orderBy(asc(editais.municipio));
  }

  /** Consulta mais simples possível, para a rota de saúde. */
  async conferir(): Promise<void> {
    await this.#banco.execute(sql`select 1`);
  }
}

/** Ordem byte a byte. Na ordem do idioma, o PostgreSQL ignora o hífen e desempata diferente do PGlite. */
function desempate(coluna: PgColumn): SQL {
  return sql`${coluna} collate "C"`;
}

function semelhanca(coluna: PgColumn, vetor: number[]): SQL<number> {
  return sql<number>`1 - (${cosineDistance(coluna, vetor)})`;
}
