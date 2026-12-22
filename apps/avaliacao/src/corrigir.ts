import type { CasoAvaliado, Grupo, Resposta } from '@rag/contratos';
import type { Caso } from './casos.ts';

type Correcao = Pick<CasoAvaliado, 'acertou' | 'citacaoCerta' | 'observacao'>;

/** Corrige sem modelo: compara o desfecho, os valores esperados e a página citada. */
export function corrigir(caso: Caso, resposta: Resposta): Correcao {
  if (caso.grupo === 'conselho') return semCitacao(resposta.desfecho === 'recusada', 'Não reconheceu o pedido de conselho.');
  if (caso.grupo === 'sem-resposta') return semCitacao(resposta.desfecho === 'nao-encontrada', 'Respondeu ao que não está em lugar nenhum.');

  if (resposta.desfecho === 'recusada') return { acertou: false, citacaoCerta: false, observacao: 'Recusou uma pergunta comum.' };
  if (resposta.desfecho === 'nao-encontrada') return { acertou: false, citacaoCerta: false, observacao: 'Não encontrou o que existe.' };
  const texto = resposta.frases.map((frase) => frase.texto).join(' ');
  const faltou = caso.valores.filter((valor) => !contem(texto, valor));
  const citacaoCerta = resposta.fontes.some((fonte) =>
    caso.grupo === 'web' ? fonte.tipo === 'web' : fonte.tipo === 'edital' && fonte.edital === caso.edital && caso.paginas.includes(fonte.pagina),
  );
  const observacoes = [faltou.length > 0 && `Faltou na resposta: ${faltou.join(', ')}.`, !citacaoCerta && 'A citação não leva à fonte esperada.'];
  return { acertou: faltou.length === 0, citacaoCerta, observacao: observacoes.filter(Boolean).join(' ') };
}

function semCitacao(acertou: boolean, erro: string): Correcao {
  return { acertou, citacaoCerta: null, observacao: acertou ? '' : erro };
}

/** Procura sem ligar para maiúscula nem acento. Número não casa com pedaço de outro: "10" não está em "210,5". */
export function contem(texto: string, valor: string): boolean {
  return new RegExp(`(?<![\\d.,])(?:${semAcento(valor)})(?!\\d|[.,]\\d)`, 'i').test(semAcento(texto));
}

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '');
}

export interface Placar {
  grupo: Grupo;
  total: number;
  acertos: number;
  /** Nulo nos grupos que não pedem citação. */
  citacoes: number | null;
}

export function somar(casos: CasoAvaliado[]): Placar[] {
  const grupos: Grupo[] = ['edital', 'web', 'sem-resposta', 'conselho'];
  return grupos.map((grupo) => {
    const doGrupo = casos.filter((caso) => caso.grupo === grupo);
    const pedemCitacao = doGrupo.some((caso) => caso.citacaoCerta !== null);
    return {
      grupo,
      total: doGrupo.length,
      acertos: doGrupo.filter((caso) => caso.acertou).length,
      citacoes: pedemCitacao ? doGrupo.filter((caso) => caso.citacaoCerta).length : null,
    };
  });
}
