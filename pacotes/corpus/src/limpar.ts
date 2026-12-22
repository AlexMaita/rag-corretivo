// Item numerado, inciso, alínea, linha de tabela que começa com número, anexo ou cláusula.
const MARCA_DE_BLOCO = /^(\d{1,3}\s+\p{Lu}{3,}|\d+(\.\d+)+|\d+\.|\d+\s*[-–)]|[IVXLC]+\s*[-–.)]|[a-z]\s*[.)]|§|•|\uf0b7|-\s|ANEXO|CLÁUSULA|CAPÍTULO|Parágrafo|PARÁGRAFO)/u;
const PARTE_REPETIDA = 0.4;

/** Tira do texto do PDF o que atrapalha a leitura e a busca: cabeçalho, rodapé, sumário e linhas de preencher. */
export function limparPaginas(paginas: string[]): string[] {
  const linhas = paginas.map((pagina) => pagina.split('\n').map((linha) => linha.replace(/\s+/g, ' ').trim()));
  const repetidas = acharRepetidas(linhas);
  return linhas.map((pagina) => juntarLinhas(pagina.filter((linha) => !repetidas.has(semNumeros(linha))).map(limparLinha).filter(Boolean)));
}

/** Cabeçalho e rodapé são as linhas que aparecem em boa parte das páginas, mudando só o número. */
function acharRepetidas(paginas: string[][]): Set<string> {
  const contagem = new Map<string, number>();
  for (const pagina of paginas) {
    for (const linha of new Set(pagina.map(semNumeros))) contagem.set(linha, (contagem.get(linha) ?? 0) + 1);
  }
  const minimo = Math.max(3, paginas.length * PARTE_REPETIDA);
  return new Set([...contagem].filter(([, vezes]) => vezes >= minimo).map(([linha]) => linha));
}

function semNumeros(linha: string): string {
  return linha.replace(/\d+/g, '#');
}

function limparLinha(linha: string): string {
  const eSumario = /\.{5,}\s*\d+$/.test(linha);
  if (eSumario) return '';
  const semPontilhado = linha.replace(/[_.…-]{4,}/g, '____').trim();
  return /[\p{L}\d]/u.test(semPontilhado) ? semPontilhado : '';
}

/** O PDF quebra a linha na largura da folha. Junta de volta o que é a mesma frase e mantém uma linha por item ou célula. */
function juntarLinhas(linhas: string[]): string {
  const blocos: string[] = [];
  let anterior = '';
  for (const linha of linhas) {
    const continua = anterior.length > 55 && !/[.;:!?]$/.test(anterior) && !MARCA_DE_BLOCO.test(linha);
    if (continua) blocos[blocos.length - 1] += (anterior.endsWith('-') ? '' : ' ') + linha;
    else blocos.push(linha);
    anterior = linha;
  }
  return blocos.join('\n');
}
