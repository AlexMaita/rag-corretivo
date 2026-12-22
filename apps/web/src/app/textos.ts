import type { Desfecho, Evento, Grupo } from '@rag/contratos';

export const ETAPAS: Record<Evento['etapa'], string> = {
  triar: 'Triar',
  recuperar: 'Recuperar',
  avaliar: 'Avaliar',
  'buscar-na-web': 'Buscar na web',
  responder: 'Responder',
  conferir: 'Conferir',
};

export const GRUPOS: Record<Grupo, string> = {
  edital: 'Está nos editais',
  web: 'Precisa da web',
  'sem-resposta': 'Não está em lugar nenhum',
  conselho: 'Pede conselho',
};

export const DESFECHOS: Record<Desfecho, string> = {
  respondida: 'Respondida',
  parcial: 'Resposta parcial',
  'nao-encontrada': 'Não encontrada',
  recusada: 'Recusada',
};

/** "2026-12-01" ou data com hora vira "01/12/2026". */
export function escreverData(data: string): string {
  return data.slice(0, 10).split('-').reverse().join('/');
}

export function escreverTempo(ms: number): string {
  if (ms < 100) return 'menos de 0,1 s';
  return `${(ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
}

export function contar(quantidade: number, singular: string, plural: string): string {
  return `${quantidade.toLocaleString('pt-BR')} ${quantidade === 1 ? singular : plural}`;
}
