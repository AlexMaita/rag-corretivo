import type { Edital, Evento } from '@rag/contratos';
import { descreverPasso, preverProxima } from './percurso';

const base = { volta: 1, ms: 1250, tokens: { entrada: 0, saida: 0 } };
const editais = [{ id: 'araruna-49-2026', municipio: 'Araruna', pregao: '49/2026' }] as Edital[];
const avaliar = (outros: object) => ({ ...base, etapa: 'avaliar', basta: false, motivo: 'Falta explicar o termo.', procurar: ['INPC'], regra: null, ...outros }) as Evento;

describe('descrição das etapas', () => {
  it('a avaliação que não basta mostra o que faltou e os tokens', () => {
    expect(descreverPasso(avaliar({ tokens: { entrada: 2100, saida: 40 } }), editais)).toEqual({
      nome: 'Avaliar', resumo: 'Não basta', desvio: true, tempo: '1,3 s',
      detalhes: ['Falta explicar o termo.', 'O que faltou: INPC.', 'Tokens: 2.100 de entrada e 40 de saída.'],
    });
  });

  it('a segunda volta aparece no nome da etapa', () => {
    expect(descreverPasso(avaliar({ volta: 2, basta: true, procurar: [] }), editais)).toMatchObject({ nome: 'Avaliar, volta 2', resumo: 'Basta', desvio: false });
  });

  it('a triagem diz o município, ou que ele não tem edital', () => {
    const triar = { ...base, etapa: 'triar', conselho: false, edital: 'araruna-49-2026', foraDoCorpus: null } as Evento;
    expect(descreverPasso(triar, editais)).toMatchObject({ resumo: 'Araruna', desvio: false });
    expect(descreverPasso({ ...triar, edital: null, foraDoCorpus: 'Curitiba' } as Evento, editais)).toMatchObject({ resumo: 'Fora dos editais', desvio: true });
  });
});

describe('próxima etapa', () => {
  it.each([
    [undefined, 'Triar'],
    [{ ...base, etapa: 'triar', conselho: true }, 'Conferir'],
    [avaliar({ basta: true }), 'Responder'],
    [avaliar({}), 'Buscar na web'],
    [avaliar({ volta: 2 }), 'Responder'],
    [{ ...base, etapa: 'buscar-na-web', paginas: [{}] }, 'Recuperar'],
    [{ ...base, etapa: 'buscar-na-web', paginas: [] }, 'Responder'],
  ])('caso %#: %s', (ultimo, esperada) => expect(preverProxima(ultimo as Evento | undefined)).toBe(esperada));
});
