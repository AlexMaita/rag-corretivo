import type { Evento } from '@rag/contratos';
import { expect, test } from 'vitest';
import { RECUSA } from '../src/dominio.ts';
import { umaPorVez } from '../src/repetivel.ts';
import { percorrer, trechoDeEdital } from './apoio.ts';

const VALOR = trechoDeEdital('1.2.3. O valor unitário máximo aceitável é de R$ 1.870,00 por conjunto.');
const INSUFICIENTE = { analise: 'Falta explicar o termo.', basta: false, procurar: ['tabela SINAPI'] };
const PAGINA = { titulo: 'SINAPI (Wikipédia)', endereco: 'https://pt.wikipedia.org/wiki/SINAPI', texto: 'O SINAPI é um sistema de custos mantido pela Caixa.' };

test('quando os trechos bastam, responde sem ir à web', async () => {
  const { caminho, resposta } = await percorrer({
    pergunta: 'Qual o valor máximo de cada lixeira em Araruna?',
    achados: [VALOR],
    redacao: [{ texto: 'O valor máximo é de R$ 1.870,00 por conjunto.', fontes: [1] }],
  });
  expect(caminho).toEqual(['triar', 'recuperar', 'avaliar', 'responder', 'conferir']);
  expect(resposta.desfecho).toBe('respondida');
  expect(resposta.referencias).toEqual([
    { numeros: [1], titulo: 'Pregão 49/2026 de Araruna (lixeiras duplas)', detalhe: 'página 4, publicado em 01/12/2026', endereco: 'https://pncp.gov.br/app/editais/1/2026/139' },
  ]);
});

test('quando falta algo, busca na web, recupera de novo e cita a página', async () => {
  const { caminho, resposta, termos } = await percorrer({
    pergunta: 'O que é a tabela SINAPI?',
    avaliacoes: [INSUFICIENTE, { analise: '', basta: true, procurar: [] }],
    redacao: [{ texto: 'É um sistema de custos mantido pela Caixa.', fontes: [1] }],
    paginas: [PAGINA],
  });
  expect(caminho).toEqual(['triar', 'recuperar', 'avaliar', 'buscar-na-web', 'recuperar', 'avaliar', 'responder', 'conferir']);
  expect(termos).toEqual(['tabela SINAPI']);
  expect(resposta.fontes[0]).toMatchObject({ tipo: 'web', coletadoEm: '2026-12-22T12:00:00.000Z', validoAte: '2026-12-29T12:00:00.000Z' });
});

test('para na segunda volta mesmo que o modelo nunca fique satisfeito', async () => {
  const { chamadas, termos, resposta } = await percorrer({
    pergunta: 'O que é a tabela SINAPI?',
    avaliacoes: [INSUFICIENTE],
    redacao: [{ texto: 'É um sistema de custos.', fontes: [1] }],
    paginas: [PAGINA],
  });
  expect(chamadas).toEqual(['avaliar', 'avaliar', 'responder']);
  expect(termos).toHaveLength(1);
  expect(resposta.desfecho).toBe('parcial');
});

test('falha na web não derruba a resposta e aparece como aviso', async () => {
  const { caminho, resposta } = await percorrer({
    pergunta: 'O que é a tabela SINAPI?',
    achados: [trechoDeEdital('O desconto incide sobre a tabela SINAPI vigente.')],
    avaliacoes: [INSUFICIENTE],
    redacao: [{ texto: 'O edital usa a tabela SINAPI vigente.', fontes: [1] }],
    paginas: new Error('fora do ar'),
  });
  expect(caminho).toEqual(['triar', 'recuperar', 'avaliar', 'buscar-na-web', 'responder', 'conferir']);
  expect(resposta.avisos[0]).toMatch(/busca na web falhou/);
  expect(resposta.frases).toHaveLength(1);
});

test('pergunta de conselho é recusada sem chamar o modelo', async () => {
  const { caminho, resposta, chamadas } = await percorrer({ pergunta: 'Vale a pena participar do pregão de Araruna?' });
  expect(caminho).toEqual(['triar', 'conferir']);
  expect(chamadas).toEqual([]);
  expect(resposta).toMatchObject({ desfecho: 'recusada', frases: [{ texto: RECUSA }] });
});

test('conselho escrito pelo modelo é trocado pela recusa', async () => {
  const { resposta } = await percorrer({
    pergunta: 'Qual o valor máximo de cada lixeira em Araruna?',
    achados: [VALOR],
    redacao: [{ texto: 'O máximo é R$ 1.870,00.', fontes: [1] }, { texto: 'Recomendo dar um lance de R$ 1.500,00.', fontes: [1] }],
  });
  expect(resposta.desfecho).toBe('recusada');
  expect(JSON.stringify(resposta)).not.toContain('1.500');
});

test('município fora do corpus derruba o veredito favorável do modelo', async () => {
  const { eventos } = await percorrer({
    pergunta: 'Qual o prazo de entrega no edital de Londrina?',
    achados: [VALOR],
    paginas: [],
  });
  const avaliada = eventos.find((evento) => evento.etapa === 'avaliar');
  expect(avaliada).toMatchObject({ basta: false, regra: 'A pergunta cita Londrina, que não está entre os editais guardados.', procurar: ['Londrina'] });
});

test('modelo fora do formato conta como trecho insuficiente e o grafo termina', async () => {
  const { resposta } = await percorrer({ pergunta: 'Qual o valor de cada lixeira?', achados: [VALOR], avaliacoes: [null], redacao: null });
  expect(resposta.desfecho).toBe('nao-encontrada');
});

test('citação que não existe não passa, e a que passa aponta para trecho recuperado', async () => {
  const { resposta } = await percorrer({
    pergunta: 'Qual o valor de cada lixeira?',
    achados: [VALOR],
    redacao: [{ texto: 'O valor é bom.', fontes: [9] }, { texto: 'O valor máximo é de R$ 1.870,00.', fontes: [1, 9] }],
  });
  expect(resposta.frases).toEqual([{ texto: 'O valor máximo é de R$ 1.870,00.', fontes: [1] }]);
  expect(resposta.retidas).toEqual([{ texto: 'O valor é bom.', motivo: 'A frase não aponta para nenhum trecho recuperado.' }]);
});

test('uma pergunta por vez: a segunda espera a primeira e começa com a web vazia', async () => {
  const ordem: string[] = [];
  const agente = umaPorVez(
    {
      async *perguntar(pergunta) {
        ordem.push(`começa ${pergunta}`);
        yield {} as Evento;
        ordem.push(`termina ${pergunta}`);
      },
    },
    { esvaziarWeb: async () => void ordem.push('esvazia') },
  );
  const ler = async (pergunta: string) => {
    for await (const _ of agente.perguntar(pergunta));
  };
  await Promise.all([ler('a'), ler('b')]);
  expect(ordem).toEqual(['esvazia', 'começa a', 'termina a', 'esvazia', 'começa b', 'termina b']);
});

test('quem abandona a leitura não prende a fila', async () => {
  const agente = umaPorVez({ async *perguntar() { yield {} as Evento; yield {} as Evento; } }, { esvaziarWeb: async () => {} });
  for await (const _ of agente.perguntar('a')) break;
  expect((await agente.perguntar('b').next()).done).toBe(false);
});
