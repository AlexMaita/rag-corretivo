import type { Edital, Evento } from '@rag/contratos';
import { contar, DESFECHOS, ETAPAS, escreverTempo } from '../textos';

export interface Passo {
  nome: string;
  resumo: string;
  tempo: string;
  /** O percurso desviou aqui: não bastou, falhou ou recusou. */
  desvio: boolean;
  detalhes: string[];
}

export function descreverPasso(evento: Evento, editais: Edital[]): Passo {
  const volta = evento.volta > 1 && (evento.etapa === 'recuperar' || evento.etapa === 'avaliar') ? `, volta ${evento.volta}` : '';
  const { entrada, saida } = evento.tokens;
  const tokens = entrada > 0 ? [`Tokens: ${entrada.toLocaleString('pt-BR')} de entrada e ${saida.toLocaleString('pt-BR')} de saída.`] : [];
  const { resumo, desvio = false, detalhes } = descreverEtapa(evento, editais);
  return { nome: ETAPAS[evento.etapa] + volta, resumo, desvio, tempo: escreverTempo(evento.ms), detalhes: [...detalhes, ...tokens] };
}

function descreverEtapa(evento: Evento, editais: Edital[]): Pick<Passo, 'resumo' | 'detalhes'> & { desvio?: boolean } {
  switch (evento.etapa) {
    case 'triar': {
      if (evento.conselho) return { resumo: 'Pede conselho', desvio: true, detalhes: ['A pergunta pede opinião. Ela é recusada em código, sem passar pelo modelo.'] };
      const edital = editais.find(({ id }) => id === evento.edital);
      if (edital) return { resumo: edital.municipio, detalhes: [`A pergunta cita ${edital.municipio}. A busca fica só no pregão ${edital.pregao}.`] };
      if (evento.foraDoCorpus) return { resumo: 'Fora dos editais', desvio: true, detalhes: [`A pergunta cita ${evento.foraDoCorpus}, que não tem edital guardado.`] };
      return { resumo: 'Todos os editais', detalhes: ['A pergunta não cita município. A busca vale para todos os editais.'] };
    }
    case 'recuperar':
      return {
        resumo: contar(evento.achados.length, 'trecho', 'trechos'),
        detalhes: evento.achados.map(({ fonte, semelhanca }) => {
          const lugar = fonte.tipo === 'edital' ? `Página ${fonte.pagina}, ${fonte.secao || 'sem título de seção'}` : `Web, ${fonte.titulo}`;
          return `${lugar} (semelhança ${semelhanca.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`;
        }),
      };
    case 'avaliar':
      return {
        resumo: evento.basta ? 'Basta' : 'Não basta',
        desvio: !evento.basta,
        detalhes: [evento.motivo, evento.regra ?? '', evento.procurar.length > 0 ? `O que faltou: ${evento.procurar.join('; ')}.` : ''].filter(Boolean),
      };
    case 'buscar-na-web':
      return {
        resumo: evento.paginas.length > 0 ? contar(evento.paginas.length, 'página nova', 'páginas novas') : 'Nada novo',
        desvio: evento.paginas.length === 0,
        detalhes: [`Provedor: ${evento.provedor}.`, ...evento.paginas.map(({ titulo, trechos }) => `${titulo}, ${contar(trechos, 'trecho', 'trechos')}`), ...evento.falhas],
      };
    case 'responder':
      return { resumo: contar(evento.frases.length, 'frase', 'frases'), detalhes: ['O modelo escreve só com os trechos recuperados e diz de qual saiu cada frase.'] };
    case 'conferir': {
      const { desfecho, retidas } = evento.resposta;
      const detalhes = ['Sem modelo: confere número e data com a fonte citada e barra conselho.'];
      if (retidas.length > 0) detalhes.push(`${contar(retidas.length, 'frase retida', 'frases retidas')}.`);
      return { resumo: DESFECHOS[desfecho], desvio: desfecho !== 'respondida', detalhes };
    }
  }
}

/** Etapa que vem depois, para a régua mostrar o que está em andamento. */
export function preverProxima(ultimo: Evento | undefined): string {
  switch (ultimo?.etapa) {
    case undefined:
      return ETAPAS.triar;
    case 'triar':
      return ultimo.conselho ? ETAPAS.conferir : ETAPAS.recuperar;
    case 'recuperar':
      return ETAPAS.avaliar;
    case 'avaliar':
      return ultimo.basta || ultimo.volta > 1 ? ETAPAS.responder : ETAPAS['buscar-na-web'];
    case 'buscar-na-web':
      return ultimo.paginas.length > 0 ? ETAPAS.recuperar : ETAPAS.responder;
    default:
      return ETAPAS.conferir;
  }
}
