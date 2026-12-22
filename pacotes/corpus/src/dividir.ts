import type { Edital, Trecho } from './tipos.ts';

const TAMANHO_ALVO = 900;
const TAMANHO_MAXIMO = 1300;
const TAMANHO_MINIMO = 40;

interface Faixa {
  inicio: number;
  fim: number;
  secao: string;
}

/** Divide cada página em trechos por item ou cláusula. Um trecho nunca atravessa a página, para a citação ter um lugar só. */
export function dividirEdital(edital: Pick<Edital, 'id' | 'paginas'>): Trecho[] {
  let secao = 'Abertura';
  return edital.paginas.flatMap((pagina, indice) => {
    const faixas = agruparLinhas(pagina, secao);
    secao = faixas.at(-1)?.secao ?? secao;
    return faixas
      .filter(({ inicio, fim }) => fim - inicio >= TAMANHO_MINIMO)
      .map((faixa, ordem) => ({
        id: `${edital.id}-p${indice + 1}-${ordem + 1}`,
        edital: edital.id,
        pagina: indice + 1,
        ...faixa,
        texto: pagina.slice(faixa.inicio, faixa.fim),
      }));
  });
}

function agruparLinhas(pagina: string, secaoAnterior: string): Faixa[] {
  const faixas: Faixa[] = [];
  let secao = secaoAnterior;
  let atual: Faixa | null = null;
  let soTitulo = false;
  for (const [inicio, fim] of separarPedacos(pagina)) {
    const titulo = lerTitulo(pagina.slice(inicio, fim));
    if (titulo) secao = titulo;
    // Título sozinho não responde nada: ele fica junto do texto que vem depois.
    if (atual && (soTitulo || (!titulo && fim - atual.inicio <= TAMANHO_ALVO))) Object.assign(atual, { fim, secao });
    else {
      atual = { inicio, fim, secao };
      faixas.push(atual);
    }
    soTitulo = titulo !== null;
  }
  return faixas;
}

/** Posições de cada linha da página. Linha longa demais é cortada em fim de frase. */
function* separarPedacos(pagina: string): Generator<[number, number]> {
  let inicio = 0;
  for (const linha of pagina.split('\n')) {
    let resto = inicio;
    const fim = inicio + linha.length;
    while (fim - resto > TAMANHO_MAXIMO) {
      const corte = pagina.lastIndexOf('. ', resto + TAMANHO_ALVO);
      const ate = corte > resto ? corte + 1 : resto + TAMANHO_ALVO;
      yield [resto, ate];
      resto = ate + 1;
    }
    if (fim > resto) yield [resto, fim];
    inicio = fim + 1;
  }
}

/** Título de seção: "9. DA HABILITAÇÃO", "CLÁUSULA QUINTA - ..." ou "ANEXO I ...". */
function lerTitulo(linha: string): string | null {
  const [numero = ''] = linha.match(/^\d{1,2}\s*[.–-]?\s+/) ?? [];
  const semNumero = linha.slice(numero.length);
  const tudoMaiusculo = numero !== '' && /^[^\p{Ll}\d]{6,80}$/u.test(semNumero);
  const anexoOuClausula = /^(ANEXO|CLÁUSULA)\s/.test(linha);
  return tudoMaiusculo || anexoOuClausula ? linha.slice(0, 80).trim() : null;
}
