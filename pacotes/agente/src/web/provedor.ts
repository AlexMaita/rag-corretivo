export interface Pagina {
  titulo: string;
  endereco: string;
  texto: string;
}

/** Contrato dos provedores de busca. Trocar de provedor não muda mais nada no agente. */
export interface Provedor {
  nome: string;
  /** Páginas já em texto puro, da mais relevante para a menos. */
  buscar(termo: string, sinal: AbortSignal): Promise<Pagina[]>;
}

export const PAGINAS_POR_TERMO = 2;
export const AGENTE = 'rag-corretivo/1.0 (projeto de estudo)';

/** Guarda o tempo que o serviço pediu para esperar, quando ele diz. */
export class ErroDoServico extends Error {
  readonly esperarMs: number;

  constructor(servico: string, resposta: Response, motivo = String(resposta.status)) {
    super(`${servico} respondeu ${motivo}`);
    this.esperarMs = (Number(resposta.headers.get('retry-after')) || 0) * 1000;
  }
}

export function exigirSucesso(resposta: Response, servico: string): Response {
  if (!resposta.ok) throw new ErroDoServico(servico, resposta);
  return resposta;
}
