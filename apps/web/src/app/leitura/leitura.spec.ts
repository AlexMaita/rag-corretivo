import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { Evento, Fonte, Resposta } from '@rag/contratos';
import { Leitura } from './leitura';

const PAGINA = 'DAS OBRIGAÇÕES\nPrestar a garantia mínima de 12 meses.\nOutra cláusula.';
const ENDERECO = 'https://pncp.gov.br/app/editais/1/2026/139';
const doEdital: Fonte = {
  tipo: 'edital', numero: 1, titulo: 'Pregão 49/2026 de Araruna', endereco: ENDERECO, texto: 'Prestar a garantia mínima de 12 meses.', edital: 'araruna-49-2026',
  pagina: 32, secao: 'DAS OBRIGAÇÕES', inicio: 15, fim: 53, publicadoEm: '2026-12-01',
};
const daWeb: Fonte = {
  tipo: 'web', numero: 2, titulo: 'Garantia (Wikipédia)', endereco: 'https://pt.wikipedia.org/wiki/Garantia', texto: 'Garantia é um compromisso <b>legal</b>.',
  coletadoEm: '2026-12-22T12:00:00.000Z', validoAte: '2026-12-29T12:00:00.000Z',
};
const base = { volta: 1, ms: 10, tokens: { entrada: 0, saida: 0 } };
const resposta: Resposta = {
  desfecho: 'respondida', fontes: [doEdital, daWeb], avisos: [], retidas: [{ texto: 'São 99 meses.', motivo: 'O número 99 não está na fonte citada.' }],
  frases: [{ texto: 'A garantia é de 12 meses.', fontes: [1] }, { texto: 'Garantia é um compromisso.', fontes: [2] }],
  referencias: [{ numeros: [1], titulo: doEdital.titulo, detalhe: 'página 32, publicado em 01/12/2026', endereco: ENDERECO }],
};
const eventos: Evento[] = [
  { ...base, etapa: 'triar', volta: 0, conselho: false, edital: 'araruna-49-2026', foraDoCorpus: null },
  { ...base, etapa: 'avaliar', basta: true, motivo: 'O prazo está no trecho 1.', procurar: [], regra: null },
  { ...base, etapa: 'conferir', resposta },
];

let tela: ComponentFixture<Leitura>;
let http: HttpTestingController;
const elemento = () => tela.nativeElement as HTMLElement;
const texto = (seletor: string) => elemento().querySelector(seletor)?.textContent?.replace(/\s+/g, ' ').trim();
const clicar = (seletor: string) => elemento().querySelector<HTMLButtonElement>(seletor)!.click();

async function responderPagina(pagina = 32, corpo = PAGINA) {
  await vi.waitFor(() => http.expectOne(`/api/editais/araruna-49-2026/paginas/${pagina}`).flush({ texto: corpo }));
  await tela.whenStable();
}

function servir(corpo: BodyInit, opcoes?: ResponseInit) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(corpo, opcoes));
}

beforeEach(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  TestBed.configureTestingModule({ imports: [Leitura], providers: [provideHttpClient(), provideHttpClientTesting()] });
  tela = TestBed.createComponent(Leitura);
  http = TestBed.inject(HttpTestingController);
  tela.detectChanges();
  http.expectOne('/api/editais').flush([{ id: 'araruna-49-2026', municipio: 'Araruna', pregao: '49/2026', assunto: 'lixeiras', publicadoEm: '2026-12-01', endereco: ENDERECO, paginas: 38 }]);
  http.expectOne('/api/exemplos').flush([{ grupo: 'edital', pergunta: 'Qual a garantia das lixeiras?' }]);
  http.expectOne('/api/saude').flush({ modo: 'demonstracao', modelo: 'modelo', gravadoEm: '2026-12-22T12:00:00.000Z' });
  await tela.whenStable();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function perguntarExemplo() {
  servir(eventos.map((evento) => `event: etapa\ndata: ${JSON.stringify(evento)}\n\n`).join('') + 'event: fim\ndata: {}\n\n');
  clicar('rag-exemplos button');
  await responderPagina();
}

it('começa com a lista de editais e diz que é demonstração', () => {
  expect(texto('.indice li')).toContain('Araruna, pregão 49/2026');
  expect(texto('.ajuda')).toContain('gravadas em 22/12/2026');
});

it('mostra a resposta, abre a página citada e marca o trecho nela', async () => {
  await perguntarExemplo();
  expect(texto('.pauta')).toContain('A garantia é de 12 meses. 1');
  expect(texto('.virar span')).toBe('Página 32 de 38');
  expect(texto('mark.aberta')).toBe('1Prestar a garantia mínima de 12 meses.');
  expect(texto('.detalhe-da-regua')).toContain('O prazo está no trecho 1.');
  expect(texto('.retidas')).toContain('O número 99 não está na fonte citada.');
});

it('a citação da web troca a folha pelo recorte, com prazo, e não interpreta HTML', async () => {
  await perguntarExemplo();
  clicar('[aria-label="Abrir a fonte 2"]');
  await tela.whenStable();
  expect(elemento().querySelector('.folha')).toBeNull();
  expect(texto('.recorte blockquote')).toBe('Garantia é um compromisso <b>legal</b>.');
  expect(texto('.recorte .prazo')).toContain('Coletado em 22/12/2026. Vale até 29/12/2026');
});

it('vira a página do edital e volta para a citada ao reabrir a fonte', async () => {
  await perguntarExemplo();
  clicar('.virar button:last-child');
  await responderPagina(33, 'Página seguinte');
  expect(texto('.folha .texto')).toBe('Página seguinte');
  expect(elemento().querySelector('mark')).toBeNull();
});

it('pergunta recusada pela API mostra o problema', async () => {
  servir(JSON.stringify({ type: 'about:blank', title: 'Muitas perguntas seguidas', status: 429, detail: 'Espere um minuto.' }), { status: 429 });
  clicar('rag-exemplos button');
  await vi.waitFor(async () => {
    await tela.whenStable();
    expect(texto('.problema')).toBe('Muitas perguntas seguidasEspere um minuto.');
  });
  expect(elemento().querySelector<HTMLButtonElement>('.campo button')!.disabled).toBe(false);
});

it('pergunta curta avisa e não chama a API', async () => {
  const chamadas = servir('');
  const campo = elemento().querySelector('textarea')!;
  campo.value = 'oi';
  campo.dispatchEvent(new Event('input'));
  clicar('.campo button');
  await tela.whenStable();
  expect(texto('.ajuda.erro')).toContain('pelo menos 8 letras');
  expect(chamadas).not.toHaveBeenCalled();
});
