import { mkdirSync } from 'node:fs';
import { criarModelo, lerServico, SERVICO_LOCAL } from '@rag/modelo';
import { dividirEdital } from './dividir.ts';
import { lerEditais } from './editais.ts';
import { guardarVetores, temVetores, textoParaBusca } from './vetores.ts';

mkdirSync(new URL('../dados/vetores/', import.meta.url), { recursive: true });
const modelo = criarModelo(lerServico(process.env) ?? SERVICO_LOCAL);

for (const edital of lerEditais()) {
  if (temVetores(edital)) {
    console.log(`${edital.id}: vetores em dia`);
    continue;
  }
  const trechos = dividirEdital(edital);
  guardarVetores(edital, trechos, await modelo.vetorizar(trechos.map((trecho) => textoParaBusca(edital, trecho)), 'documento'));
  console.log(`${edital.id}: ${trechos.length} vetores gravados`);
}
