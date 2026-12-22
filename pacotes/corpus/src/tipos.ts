/** Qual arquivo do PNCP baixar. A lista fica em dados/fontes.json. */
export interface Fonte {
  id: string;
  cnpj: string;
  ano: number;
  sequencial: number;
  arquivo: number;
  pregao: string;
  assunto: string;
}

export interface Edital {
  id: string;
  municipio: string;
  orgao: string;
  pregao: string;
  assunto: string;
  objeto: string;
  /** Data de publicação no PNCP, no formato AAAA-MM-DD. */
  publicadoEm: string;
  /** Página pública da contratação no PNCP. */
  pagina: string;
  /** Endereço do PDF de onde o texto saiu. */
  arquivo: string;
  baixadoEm: string;
  /** Texto limpo de cada página, na ordem. A posição 0 é a página 1. */
  paginas: string[];
}

/** Pedaço de uma página. `inicio` e `fim` são posições no texto da página, usadas para marcar o trecho na tela. */
export interface Trecho {
  id: string;
  edital: string;
  pagina: number;
  inicio: number;
  fim: number;
  secao: string;
  texto: string;
}
