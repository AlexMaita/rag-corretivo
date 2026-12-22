const AMORTECEDOR = 60;

/**
 * Junta listas ordenadas por critérios diferentes usando só a posição em cada uma (reciprocal rank fusion). Distância de
 * vetor e pontos de palavra não têm a mesma escala, então somar os dois valores não faria sentido.
 */
export function fundir<T extends { id: string }>(listas: T[][]): T[] {
  const pontos = new Map<string, number>();
  const itens = new Map<string, T>();
  for (const lista of listas) {
    for (const [posicao, item] of lista.entries()) {
      itens.set(item.id, item);
      pontos.set(item.id, (pontos.get(item.id) ?? 0) + 1 / (AMORTECEDOR + posicao));
    }
  }
  return [...itens.values()].sort((a, b) => pontos.get(b.id)! - pontos.get(a.id)!);
}
