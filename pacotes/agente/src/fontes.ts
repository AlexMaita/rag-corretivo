import type { Achado } from '@rag/banco';
import type { Fonte, Referencia } from '@rag/contratos';

/** Numera os trechos recuperados. O número é o que o modelo cita e o que a tela mostra. */
export function numerar(achados: Achado[]): Fonte[] {
  return achados.map((achado, posicao) => {
    const comum = { numero: posicao + 1, endereco: achado.endereco, texto: achado.texto };
    if (achado.tipo === 'web') {
      return { ...comum, tipo: 'web', titulo: achado.titulo, coletadoEm: achado.coletadoEm.toISOString(), validoAte: achado.validoAte.toISOString() };
    }
    const { edital, pagina, secao, inicio, fim, publicadoEm, pregao, municipio, assunto } = achado;
    return { ...comum, tipo: 'edital', titulo: `Pregão ${pregao} de ${municipio} (${assunto})`, edital, pagina, secao, inicio, fim, publicadoEm };
  });
}

/** Lista de fontes sem repetir página nem endereço. */
export function listarReferencias(fontes: Fonte[]): Referencia[] {
  const referencias = new Map<string, Referencia>();
  for (const fonte of fontes) {
    const chave = fonte.tipo === 'edital' ? `${fonte.edital} ${fonte.pagina}` : fonte.endereco;
    const conhecida = referencias.get(chave);
    if (conhecida) conhecida.numeros.push(fonte.numero);
    else referencias.set(chave, { numeros: [fonte.numero], titulo: fonte.titulo, detalhe: detalhar(fonte), endereco: fonte.endereco });
  }
  return [...referencias.values()];
}

function detalhar(fonte: Fonte): string {
  if (fonte.tipo === 'edital') return `página ${fonte.pagina}, publicado em ${emPortugues(fonte.publicadoEm)}`;
  return `coletada em ${emPortugues(fonte.coletadoEm)}, vale até ${emPortugues(fonte.validoAte)}`;
}

function emPortugues(data: string): string {
  return data.slice(0, 10).split('-').reverse().join('/');
}
