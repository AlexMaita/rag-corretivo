import type { Uso } from '@rag/contratos';

/** Dólares por milhão de tokens. Valores inventados para mostrar a conta: o modelo local não cobra nada. */
export const PRECO_ILUSTRATIVO = { entrada: 0.1, saida: 0.4 };

export function calcularCusto({ entrada, saida }: Uso): number {
  return (entrada * PRECO_ILUSTRATIVO.entrada + saida * PRECO_ILUSTRATIVO.saida) / 1_000_000;
}
