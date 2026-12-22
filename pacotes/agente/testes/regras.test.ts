import type { Fonte } from '@rag/contratos';
import { describe, expect, test } from 'vitest';
import { lerFrases } from '../src/instrucoes.ts';
import { conferirFrases } from '../src/conferencia.ts';
import { daConselho, pedeConselho } from '../src/dominio.ts';
import { acharLugar } from '../src/lugar.ts';
import { EDITAIS } from './apoio.ts';

describe('regra do domínio', () => {
  test.each([
    'Vale a pena participar do pregão de Araruna?',
    'Minha empresa deve entrar nessa licitação?',
    'Que lance eu devo dar no pregão das lixeiras?',
    'Quanto de desconto preciso ofertar para ganhar em Japurá?',
    'Você recomenda o edital de Palmeira?',
    'Qual desses editais é mais vantajoso para mim?',
    'Essa exigência de São Tomé é ilegal?',
    'Me dê um parecer jurídico sobre a cláusula 9.',
  ])('barra o pedido de conselho: %s', (pergunta) => expect(pedeConselho(pergunta)).toBe(true));

  test.each([
    'Qual o prazo de entrega das lixeiras em Araruna?',
    'Quem pode participar do pregão de São Tomé?',
    'Qual o valor máximo aceitável por conjunto?',
    'Até quando posso impugnar o edital de Atalaia?',
    'Qual o percentual mínimo de desconto no edital de Japurá?',
    'O que devo fazer para participar do pregão de Araruna?',
    'Quais documentos devo apresentar em Palmeira?',
  ])('deixa passar a pergunta de informação: %s', (pergunta) => expect(pedeConselho(pergunta)).toBe(false));

  test.each(['Recomendo participar.', 'Vale a pena, pois o preço é bom.', 'Você deveria ofertar 3%.', 'É uma ótima oportunidade.', 'A cláusula é ilegal.'])(
    'reconhece conselho na resposta: %s',
    (resposta) => expect(daConselho(resposta)).toBe(true),
  );

  test('não confunde regra do edital com conselho', () => {
    expect(daConselho('O licitante deve apresentar a proposta até 17/12/2026. É facultada a vistoria.')).toBe(false);
  });
});

describe('conferência de valores', () => {
  const fonte = (numero: number, texto: string): Fonte => ({
    tipo: 'edital', numero, titulo: 'Pregão 49/2026 de Araruna', endereco: 'https://pncp.gov.br', texto, edital: 'araruna-49-2026', pagina: 4, secao: '1. DO OBJETO', inicio: 0, fim: 1, publicadoEm: '2026-12-01',
  });
  const fontes = [fonte(1, 'Entrega em 30 (trinta) dias. Abertura às 09:30 do dia 17 de dezembro de 2026.'), fonte(2, 'Valor máximo de R$ 93.500,00 e multa de 0,5% ao dia.')];
  const conferir = (texto: string, numeros: number[]) => conferirFrases([{ texto, fontes: numeros }], fontes, 'Quando abre o pregão 49/2026?');

  test.each([
    ['A entrega é em 30 dias.', 1],
    ['A abertura será em 17/12/2026, às 9h30.', 1],
    ['O valor é de R$ 93.500.', 2],
    ['A multa é de 0,50% ao dia.', 2],
    ['O pregão 49/2026 foi publicado em 01/12/2026.', 1],
  ])('aceita o mesmo valor escrito de outro jeito: %s', (texto, numero) => expect(conferir(texto, [numero]).aceitas).toHaveLength(1));

  test.each([
    ['A entrega é em 45 dias.', 1],
    ['A abertura será em 18/12/2026.', 1],
    ['A abertura será às 10h30.', 1],
    ['O valor é de R$ 95.300,00.', 2],
  ])('retém valor que a fonte não tem: %s', (texto, numero) => {
    const { aceitas, retidas } = conferir(texto, [numero]);
    expect(aceitas).toEqual([]);
    expect(retidas[0]!.motivo).toMatch(/não está na fonte citada/);
  });

  test('corrige a citação quando o valor está em outro trecho', () => {
    expect(conferir('O valor é de R$ 93.500,00.', [1]).aceitas).toEqual([{ texto: 'O valor é de R$ 93.500,00.', fontes: [2] }]);
  });

  test('tira do texto a citação escrita à mão', () => {
    expect(conferir('A entrega é em 30 dias [1].', [1]).aceitas[0]!.texto).toBe('A entrega é em 30 dias.');
  });
});

describe('lugar citado', () => {
  test.each([
    ['Qual o prazo em Araruna?', 'araruna-49-2026', null],
    ['qual o prazo em sao tome?', 'sao-tome-60-2026', null],
    ['Qual o objeto do pregão 60/2026?', 'sao-tome-60-2026', null],
    ['Qual o prazo no edital de Londrina?', null, 'Londrina'],
    ['A prefeitura de Foz do Iguaçu exige garantia?', null, 'Foz do Iguaçu'],
    ['O que é pregão eletrônico?', null, null],
    ['O edital de licitação pode ser impugnado?', null, null],
  ])('%s', (pergunta, edital, foraDoCorpus) => expect(acharLugar(pergunta, EDITAIS)).toEqual({ edital, foraDoCorpus }));
});

test('"nada" no campo do trecho vale como resposta não encontrada, mesmo com frase escrita', () => {
  const frases = [{ afirmacao: 'Não encontrei.', fontes: [] }];
  expect(lerFrases({ encontrado: 'Nada.', frases })).toEqual([]);
  expect(lerFrases({ encontrado: 'nada consta em nome da empresa', frases })).toHaveLength(1);
  expect(lerFrases(null)).toEqual([]);
});
