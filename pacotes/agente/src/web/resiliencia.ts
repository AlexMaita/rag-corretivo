import { setTimeout as dormir } from 'node:timers/promises';
import { ErroDoServico } from './provedor.ts';

const TENTATIVAS = 3;
const PRIMEIRA_ESPERA_MS = 200;
const MAIOR_ESPERA_MS = 10_000;
const TEMPO_LIMITE_MS = 10_000;
const FALHAS_PARA_ABRIR = 3;
const TEMPO_ABERTO_MS = 30_000;

/**
 * Disjuntor: depois de 3 buscas seguidas sem sucesso, para de tentar por 30 segundos. Assim um serviço fora do ar não
 * faz toda pergunta esperar pelo tempo limite. Passado o prazo, uma busca de teste decide se ele fecha ou abre de novo.
 */
export class Disjuntor {
  readonly #relogio: () => number;
  #falhas = 0;
  #abertoAte = 0;

  constructor(relogio: () => number = Date.now) {
    this.#relogio = relogio;
  }

  get aberto(): boolean {
    return this.#relogio() < this.#abertoAte;
  }

  async executar<T>(acao: () => Promise<T>): Promise<T> {
    if (this.aberto) throw new Error('a busca está em pausa depois de falhas seguidas');
    try {
      const resultado = await acao();
      this.#falhas = 0;
      return resultado;
    } catch (erro) {
      this.#falhas += 1;
      if (this.#falhas >= FALHAS_PARA_ABRIR) this.#abertoAte = this.#relogio() + TEMPO_ABERTO_MS;
      throw erro;
    }
  }
}

/** Tenta até 3 vezes, com espera de 200 e 400 ms ou a que o serviço pedir, e desiste de cada tentativa em 10 segundos. */
export async function insistir<T>(acao: (sinal: AbortSignal) => Promise<T>, esperar: (ms: number) => Promise<unknown> = dormir): Promise<T> {
  for (let tentativa = 1; ; tentativa++) {
    try {
      return await acao(AbortSignal.timeout(TEMPO_LIMITE_MS));
    } catch (erro) {
      if (tentativa === TENTATIVAS) throw erro;
      const pedida = erro instanceof ErroDoServico ? erro.esperarMs : 0;
      await esperar(Math.min(MAIOR_ESPERA_MS, Math.max(pedida, PRIMEIRA_ESPERA_MS * 2 ** (tentativa - 1))));
    }
  }
}
