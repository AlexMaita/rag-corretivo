/** Minúsculas e sem acento, para comparar palavras. O `\b` das expressões regulares não entende letra acentuada. */
export function simplificar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
