import { describe, expect, test } from 'vitest';
import { dividirEdital } from '../src/dividir.ts';
import { lerEditais } from '../src/editais.ts';
import { limparPaginas } from '../src/limpar.ts';
import { acharNomes, PADROES_PESSOAIS, retirarDadosPessoais } from '../src/privacidade.ts';
import { lerTrechos } from '../src/vetores.ts';

const editais = lerEditais();

describe('corpus versionado', () => {
  test('tem seis editais com origem e data de publicação', () => {
    expect(editais).toHaveLength(6);
    for (const edital of editais) {
      expect(edital.pagina).toMatch(/^https:\/\/pncp\.gov\.br\/app\/editais\/\d{14}\/2026\/\d+$/);
      expect(edital.publicadoEm).toMatch(/^2026-\d\d-\d\d$/);
    }
  });

  test.each(Object.entries(PADROES_PESSOAIS))('não tem %s em nenhuma página', (_tipo, padrao) => {
    for (const edital of editais) {
      for (const [indice, pagina] of [edital.objeto, ...edital.paginas].entries()) {
        expect(pagina.match(padrao), `${edital.id}, página ${indice}`).toBeNull();
      }
    }
  });

  test('não tem nome de pessoa reconhecível', () => {
    for (const edital of editais) expect(edital.paginas.flatMap(acharNomes), edital.id).toEqual([]);
  });

  test('cada trecho está na página que diz estar', () => {
    for (const edital of editais) {
      for (const trecho of dividirEdital(edital)) {
        expect(edital.paginas[trecho.pagina - 1]!.slice(trecho.inicio, trecho.fim)).toBe(trecho.texto);
      }
    }
  });

  test('os vetores guardados são do texto atual', () => {
    for (const edital of editais) {
      const trechos = lerTrechos(edital);
      expect(trechos.every((trecho) => trecho.vetor.length === 768 && trecho.vetor.some((numero) => numero !== 0))).toBe(true);
    }
  });
});

describe('dados pessoais', () => {
  test.each([
    ['CPF nº 111.444.777-35.', 'CPF nº [dado pessoal retirado].'],
    ['E-mail: compras@exemplo.pr.gov.br', 'E-mail: [dado pessoal retirado]'],
    ['Fone: (44) 3333-4444 ou (44) 99999-1111', 'Fone: [dado pessoal retirado] ou [dado pessoal retirado]'],
    ['pregoeira, Fulana Beltrana Sicrana, designada', 'pregoeira, [dado pessoal retirado], designada'],
    ['Sr. FULANO BELTRANO\nDOS SANTOS, brasileiro', 'Sr. [dado pessoal retirado], brasileiro'],
    ['Marcos Exemplo da Silva\nPrefeito Municipal', '[dado pessoal retirado]\nPrefeito Municipal'],
  ])('retira: %s', (texto, esperado) => expect(retirarDadosPessoais(texto)).toBe(esperado));

  test.each(['Praça Nossa Senhora do Rocio, nº 390', 'Secretaria Municipal de Agricultura e Meio Ambiente', 'CNPJ nº 75.359.760/0001-99', 'Rua José Bento dos Santos, 2', 'PREGÃO ELETRÔNICO Nº 67/2026'])(
    'mantém o que é público: %s',
    (texto) => expect(retirarDadosPessoais(texto)).toBe(texto),
  );
});

describe('limpeza e divisão', () => {
  test('tira cabeçalho e rodapé que se repetem, mesmo com o número da página mudando', () => {
    const paginas = [1, 2, 3, 4].map((numero) => `MUNICÍPIO DE EXEMPLO\n1.${numero}. Texto da página ${'abcd'[numero - 1]}.\nPágina ${numero} de 4`);
    expect(limparPaginas(paginas)).toEqual(['1.1. Texto da página a.', '1.2. Texto da página b.', '1.3. Texto da página c.', '1.4. Texto da página d.']);
  });

  test('junta a frase quebrada pela largura da folha e tira o sumário', () => {
    const pagina = '1. DO OBJETO ........................ 4\n1.1. O prazo de entrega é de até 15 (quinze) dias corridos, contados do\nrecebimento da ordem de compra.\n1.2. Outro item.';
    expect(limparPaginas([pagina])).toEqual(['1.1. O prazo de entrega é de até 15 (quinze) dias corridos, contados do recebimento da ordem de compra.\n1.2. Outro item.']);
  });

  test('a seção continua na página seguinte e o trecho não atravessa a página', () => {
    const trechos = dividirEdital({
      id: 'exemplo',
      paginas: ['8. DAS SANÇÕES\n8.1. A multa por atraso é de 0,5% ao dia sobre o valor da parcela.', '8.2. O impedimento de licitar pode chegar a três anos completos.'],
    });
    expect(trechos.map(({ id, pagina, secao }) => ({ id, pagina, secao }))).toEqual([
      { id: 'exemplo-p1-1', pagina: 1, secao: '8. DAS SANÇÕES' },
      { id: 'exemplo-p2-1', pagina: 2, secao: '8. DAS SANÇÕES' },
    ]);
  });
});
