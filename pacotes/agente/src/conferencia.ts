import type { Fonte, Frase, FraseRetida } from '@rag/contratos';
import { lerValores } from './valores.ts';

export interface Conferida {
  aceitas: Frase[];
  retidas: FraseRetida[];
}

/**
 * Confere cada frase contra as fontes, sem modelo. Fica retida a frase sem fonte válida ou com número, data ou hora que a
 * fonte citada não tem. Se o valor está em outro trecho recuperado, a citação é corrigida.
 */
export function conferirFrases(frases: Frase[], fontes: Fonte[], pergunta: string): Conferida {
  const daPergunta = lerValores(pergunta, { extenso: true });
  const conferida: Conferida = { aceitas: [], retidas: [] };
  for (const frase of frases) {
    const texto = frase.texto.replace(/\s*\[[\d,\s]+\]/g, '').trim();
    if (!texto) continue;
    const citadas = fontes.filter((fonte) => frase.fontes.includes(fonte.numero));
    // Na resposta, número por extenso não é conferido: "um" e "uma" quase sempre são artigo.
    const valores = [...lerValores(texto, { extenso: false })].filter((valor) => !daPergunta.has(valor));
    const faltando = valores.filter((valor) => !citadas.some((fonte) => valoresDaFonte(fonte).has(valor)));
    const corrigida = faltando.length > 0 && fontes.find((fonte) => valores.every((valor) => valoresDaFonte(fonte).has(valor)));

    if (corrigida) conferida.aceitas.push({ texto, fontes: [corrigida.numero] });
    else if (citadas.length === 0) conferida.retidas.push({ texto, motivo: 'A frase não aponta para nenhum trecho recuperado.' });
    else if (faltando.length > 0) conferida.retidas.push({ texto, motivo: `O valor ${faltando.join(' e ')} não está na fonte citada.` });
    else conferida.aceitas.push({ texto, fontes: citadas.map((fonte) => fonte.numero) });
  }
  return conferida;
}

function valoresDaFonte(fonte: Fonte): Set<string> {
  const cabecalho = fonte.tipo === 'edital' ? `página ${fonte.pagina}, ${fonte.publicadoEm.split('-').reverse().join('/')}, ${fonte.secao}` : '';
  return lerValores(`${fonte.titulo} ${cabecalho} ${fonte.texto}`, { extenso: true });
}
