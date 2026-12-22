/** Erro com mensagem escrita para quem usa: diz o que aconteceu e o que fazer. */
export class ErroExplicado extends Error {
  override name = 'ErroExplicado';
}

export class SemGravacao extends ErroExplicado {
  override name = 'SemGravacao';
  constructor() {
    super('A demonstração só tem resposta gravada para os exemplos prontos. Para perguntar outra coisa, ligue o Ollama e preencha o .env, como explica o README.');
  }
}
