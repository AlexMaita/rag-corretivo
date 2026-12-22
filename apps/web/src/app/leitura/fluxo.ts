export interface Mensagem {
  tipo: string;
  dados: unknown;
}

/** Lê um corpo text/event-stream. O navegador só oferece EventSource para GET, e a pergunta vai por POST. */
export async function* lerFluxo(corpo: ReadableStream<Uint8Array<ArrayBuffer>>): AsyncGenerator<Mensagem> {
  let pendente = '';
  for await (const parte of corpo.pipeThrough(new TextDecoderStream())) {
    const blocos = (pendente + parte).split('\n\n');
    // O último pedaço pode ter chegado pela metade.
    pendente = blocos.pop() ?? '';
    for (const bloco of blocos) yield lerBloco(bloco);
  }
}

function lerBloco(bloco: string): Mensagem {
  const campos = new Map(bloco.split('\n').map((linha) => [linha.slice(0, linha.indexOf(':')), linha.slice(linha.indexOf(':') + 2)]));
  return { tipo: campos.get('event') ?? '', dados: JSON.parse(campos.get('data') ?? 'null') };
}
