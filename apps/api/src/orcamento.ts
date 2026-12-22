import type { Uso } from '@rag/contratos';
import { ErroExplicado } from '@rag/modelo';

export class OrcamentoEsgotado extends ErroExplicado {
  override name = 'OrcamentoEsgotado';
  constructor(limite: number) {
    super(`O limite de ${limite.toLocaleString('pt-BR')} tokens do dia acabou. Ele volta à meia-noite.`);
  }
}

/** Soma os tokens do dia, em memória. Reiniciar a API zera a conta. */
export class Orcamento {
  readonly #limite: number;
  readonly #agora: () => Date;
  #dia = '';
  #gastos = 0;

  constructor(limite: number, agora: () => Date = () => new Date()) {
    this.#limite = limite;
    this.#agora = agora;
  }

  exigir(): void {
    this.#virarODia();
    if (this.#limite > 0 && this.#gastos >= this.#limite) throw new OrcamentoEsgotado(this.#limite);
  }

  gastar({ entrada, saida }: Uso): void {
    this.#virarODia();
    this.#gastos += entrada + saida;
  }

  #virarODia(): void {
    const hoje = this.#agora().toDateString();
    if (hoje !== this.#dia) {
      this.#dia = hoje;
      this.#gastos = 0;
    }
  }
}
