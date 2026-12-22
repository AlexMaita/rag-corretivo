import { criarAgente, criarWikipedia, umaPorVez } from '@rag/agente';
import { prepararAcervo } from '@rag/banco';
import { gravar, lerServico, SERVICO_LOCAL } from '@rag/modelo';
import { EXEMPLOS } from './exemplos.ts';
import { GRAVACOES } from './montar.ts';

// Grava as respostas dos exemplos da tela. O que já está no arquivo não é pedido de novo.
const canal = gravar(GRAVACOES);
const { acervo, fechar } = await prepararAcervo(undefined);
const servico = lerServico(process.env) ?? SERVICO_LOCAL;
const agente = umaPorVez(criarAgente({ acervo, editais: await acervo.listarEditais(), servico, abrirCanal: () => canal, criarProvedor: ({ buscar }) => criarWikipedia(buscar) }), acervo);

for (const { grupo, pergunta } of EXEMPLOS) {
  console.log(`\n[${grupo}] ${pergunta}`);
  for await (const evento of agente.perguntar(pergunta)) {
    if (evento.etapa === 'avaliar') console.log(`  basta: ${evento.basta}. ${evento.motivo} ${evento.procurar.join('; ')}`);
    if (evento.etapa === 'buscar-na-web') console.log(`  web: ${evento.paginas.map((pagina) => pagina.titulo).join('; ')} ${evento.falhas.join(' ')}`);
    if (evento.etapa === 'conferir') console.log(`  ${evento.resposta.desfecho}: ${evento.resposta.frases.map((frase) => `${frase.texto} [${frase.fontes}]`).join(' ')}`);
  }
}
await fechar();
