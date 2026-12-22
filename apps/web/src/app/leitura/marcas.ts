import type { FonteEdital } from '@rag/contratos';

export interface Pedaco {
  texto: string;
  /** Citação que marca este pedaço, ou null para o texto comum. */
  numero: number | null;
  /** Primeiro pedaço da marca: é nele que o número aparece na margem. */
  comeco: boolean;
}

/** Divide a página em parágrafos e cada parágrafo em pedaços marcados ou não. As posições vêm da API. */
export function marcarPagina(texto: string, fontes: Pick<FonteEdital, 'numero' | 'inicio' | 'fim'>[]): Pedaco[][] {
  const paragrafos: Pedaco[][] = [];
  let inicioDaLinha = 0;
  for (const linha of texto.split('\n')) {
    const fimDaLinha = inicioDaLinha + linha.length;
    const cortes = [inicioDaLinha, fimDaLinha, ...fontes.flatMap(({ inicio, fim }) => [inicio, fim])]
      .filter((posicao) => posicao >= inicioDaLinha && posicao <= fimDaLinha)
      .sort((a, b) => a - b);
    const pedacos: Pedaco[] = [];
    for (const [ordem, de] of cortes.entries()) {
      const ate = cortes[ordem + 1];
      if (ate === undefined || ate === de) continue;
      const fonte = fontes.find(({ inicio, fim }) => de >= inicio && ate <= fim);
      pedacos.push({ texto: texto.slice(de, ate), numero: fonte?.numero ?? null, comeco: fonte?.inicio === de });
    }
    if (pedacos.length > 0) paragrafos.push(pedacos);
    inicioDaLinha = fimDaLinha + 1;
  }
  return paragrafos;
}
