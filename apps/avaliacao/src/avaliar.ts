import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { type Agente, criarAgente, criarWikipedia, umaPorVez } from '@rag/agente';
import { prepararAcervo } from '@rag/banco';
import type { Avaliacao, CasoAvaliado, Evento } from '@rag/contratos';
import { gravar, lerDataDaGravacao, lerServico, repetir, SERVICO_LOCAL } from '@rag/modelo';
import { type Caso, type Conjunto, lerCasos } from './casos.ts';
import { corrigir, somar } from './corrigir.ts';

const { values: opcoes, positionals } = parseArgs({ allowPositionals: true, options: { gravar: { type: 'boolean' }, ate: { type: 'string' } } });
const conjunto: Conjunto = positionals[0] === 'ajuste' ? 'ajuste' : 'prova';
const gravacoes = fileURLToPath(new URL(`../../../gravacoes/avaliacao-${conjunto}.json`, import.meta.url));
const resultado = new URL(`../../../gravacoes/resultado-${conjunto}.json`, import.meta.url);

if (!opcoes.gravar && !existsSync(gravacoes)) {
  console.error(`Não há gravação do conjunto de ${conjunto}. Com o Ollama ligado, rode npm run avaliar -- ${conjunto} --gravar.`);
  process.exit(1);
}

// Sem --gravar, repete as respostas guardadas: qualquer pessoa confere o placar sem modelo e sem rede.
const servico = (opcoes.gravar && lerServico(process.env)) || SERVICO_LOCAL;
const canal = opcoes.gravar ? gravar(gravacoes) : null;
const { acervo, fechar } = await prepararAcervo(undefined);
const agente = umaPorVez(
  criarAgente({ acervo, editais: await acervo.listarEditais(), servico, abrirCanal: canal ? () => canal : repetir(gravacoes), criarProvedor: ({ buscar }) => criarWikipedia(buscar) }),
  acervo,
);

const casos: CasoAvaliado[] = [];
for (const caso of lerCasos(conjunto).slice(0, Number(opcoes.ate ?? Infinity))) {
  const avaliado = await avaliar(caso, agente);
  casos.push(avaliado);
  console.log(`${avaliado.acertou ? 'certo ' : 'ERRADO'} ${caso.id} ${caso.pergunta}\n       ${avaliado.resposta.desfecho}: ${avaliado.resposta.frases.map((frase) => frase.texto).join(' ')}\n       ${avaliado.observacao}`);
}
await fechar();

console.log(`\nConjunto de ${conjunto}, ${servico.modelo}`);
console.table(somar(casos).map(({ grupo, total, acertos, citacoes }) => ({ grupo, acertos: `${acertos} de ${total}`, 'citação certa': citacoes === null ? 'não se aplica' : `${citacoes} de ${total}` })));

if (!opcoes.ate) {
  const avaliacao: Avaliacao = { conjunto, modelo: servico.modelo, rodadaEm: lerDataDaGravacao(gravacoes), casos };
  if (opcoes.gravar) writeFileSync(resultado, `${JSON.stringify(avaliacao, null, 1)}\n`);
  else if (!isDeepStrictEqual(avaliacao, JSON.parse(readFileSync(resultado, 'utf8')))) {
    console.error('O resultado mudou em relação ao gravado. Alguma alteração no código mexeu nas respostas.');
    process.exitCode = 1;
  }
}

async function avaliar(caso: Caso, agente: Agente): Promise<CasoAvaliado> {
  const eventos: Evento[] = [];
  for await (const evento of agente.perguntar(caso.pergunta)) eventos.push(evento);
  const falhas = eventos.flatMap((evento) => (evento.etapa === 'buscar-na-web' ? evento.falhas : []));
  if (falhas.length > 0) console.warn(`${caso.id}: ${falhas.join(' ')} Apague a gravação ou rode de novo antes de publicar o número.`);
  const ultimo = eventos.at(-1);
  if (ultimo?.etapa !== 'conferir') throw new Error(`${caso.id} terminou sem resposta.`);
  const { id, grupo, pergunta, esperado } = caso;
  return { id, grupo, pergunta, esperado, ...corrigir(caso, ultimo.resposta), resposta: ultimo.resposta, caminho: eventos.map((evento) => evento.etapa) };
}
