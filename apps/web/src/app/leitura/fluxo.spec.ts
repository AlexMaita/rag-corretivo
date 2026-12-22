import { lerFluxo } from './fluxo';

it('junta mensagem que chegou em pedaços, mesmo cortada no meio de uma letra', async () => {
  const bytes = new TextEncoder().encode('event: etapa\ndata: {"motivo":"não"}\n\nevent: fim\ndata: {}\n\n');
  const corte = bytes.indexOf(0xc3) + 1;
  const corpo = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controle) {
      for (const parte of [bytes.slice(0, corte), bytes.slice(corte, corte + 9), bytes.slice(corte + 9)]) controle.enqueue(parte);
      controle.close();
    },
  });
  const lidas = [];
  for await (const mensagem of lerFluxo(corpo)) lidas.push(mensagem);
  expect(lidas).toEqual([{ tipo: 'etapa', dados: { motivo: 'não' } }, { tipo: 'fim', dados: {} }]);
});
