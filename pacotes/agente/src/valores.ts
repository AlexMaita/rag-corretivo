const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const POR_EXTENSO: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, três: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, quinze: 15,
  vinte: 20, trinta: 30, quarenta: 40, sessenta: 60, noventa: 90, cem: 100,
};

const DATA_COM_NUMEROS = /\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/g;
const DATA_POR_EXTENSO = new RegExp(String.raw`\b(\d{1,2})º?\s+de\s+(${MESES.join('|')})(?:\s+de\s+(\d{4}))?`, 'gi');
const HORA = /\b(\d{1,2})\s?(?:h\s?(\d{2})?(?:\s?min)?|:(\d{2}))(?![\p{L}\d])/giu;
const NUMERO = /\d+(?:\.\d{3})*(?:,\d+)?/g;

/**
 * Datas, horas e números de um texto, em formato comparável: "17 de dezembro de 2026" e "17.12.2026" viram o mesmo valor,
 * assim como "R$ 1.870,00" e "1870".
 */
export function lerValores(texto: string, { extenso }: { extenso: boolean }): Set<string> {
  const valores = new Set<string>();
  let resto = texto.replace(DATA_COM_NUMEROS, (_, dia, mes, ano) => anotar(data(dia, mes), `${data(dia, mes)}/${ano}`));
  resto = resto.replace(DATA_POR_EXTENSO, (_, dia, mes, ano) => {
    const curta = data(dia, String(MESES.indexOf(mes.toLowerCase()) + 1));
    return ano ? anotar(curta, `${curta}/${ano}`) : anotar(curta);
  });
  // Hora cheia vira só o número, para "9h", "09:00" e "9 horas" serem iguais.
  resto = resto.replace(HORA, (_, hora, minutos = '00', depoisDoPonto = minutos) => anotar(`${Number(hora)}${depoisDoPonto === '00' ? '' : `h${depoisDoPonto}`}`));
  for (const [numero] of resto.matchAll(NUMERO)) valores.add(String(Number(numero.replaceAll('.', '').replace(',', '.'))));
  if (extenso) for (const palavra of resto.toLowerCase().match(/\p{L}+/gu) ?? []) if (palavra in POR_EXTENSO) valores.add(String(POR_EXTENSO[palavra]));
  return valores;

  function anotar(...lidos: string[]): string {
    for (const lido of lidos) valores.add(lido);
    return ' ';
  }
}

function data(dia: string, mes: string): string {
  return `${Number(dia)}/${Number(mes)}`;
}
