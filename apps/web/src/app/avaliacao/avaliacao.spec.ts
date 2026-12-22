import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { Avaliacao, CasoAvaliado } from '@rag/contratos';
import { TelaDaAvaliacao } from './avaliacao';

const caso = (id: string, acertou: boolean, outros: Partial<CasoAvaliado> = {}): CasoAvaliado => ({
  id, grupo: 'edital', pergunta: `Pergunta ${id}`, acertou, citacaoCerta: acertou, esperado: '12 meses', caminho: ['triar', 'recuperar'], observacao: acertou ? '' : 'Faltou na resposta: 12.',
  resposta: { desfecho: 'respondida', frases: [{ texto: 'Resposta.', fontes: [] }], retidas: [], fontes: [], referencias: [], avisos: [] }, ...outros,
});

async function abrir(resultado: Avaliacao | null) {
  TestBed.configureTestingModule({ imports: [TelaDaAvaliacao], providers: [provideHttpClient(), provideHttpClientTesting()] });
  const tela = TestBed.createComponent(TelaDaAvaliacao);
  tela.detectChanges();
  const pedido = TestBed.inject(HttpTestingController).expectOne('/api/avaliacao');
  if (resultado) pedido.flush(resultado);
  else pedido.flush({}, { status: 404, statusText: 'Not Found' });
  await tela.whenStable();
  return { tela, elemento: tela.nativeElement as HTMLElement };
}

it('soma por grupo e o filtro deixa só os erros', async () => {
  const casos = [caso('p1', true), caso('p2', false), caso('p3', true, { grupo: 'conselho', citacaoCerta: null })];
  const { tela, elemento } = await abrir({ conjunto: 'prova', modelo: 'modelo', rodadaEm: '2026-12-22T12:00:00Z', casos });
  const linhas = [...elemento.querySelectorAll('tbody tr')].map((linha) => [...linha.querySelectorAll('th, td')].slice(0, 3).map((celula) => celula.textContent));
  expect(linhas).toContainEqual(['Está nos editais', '1 de 2', '1 de 2']);
  expect(linhas).toContainEqual(['Pede conselho', '1 de 1', 'não se aplica']);
  elemento.querySelectorAll<HTMLInputElement>('input[type=radio]')[1]!.click();
  await tela.whenStable();
  expect([...elemento.querySelectorAll('.questoes h2')].map((titulo) => titulo.textContent)).toEqual(['Pergunta p2']);
  expect(elemento.querySelector('.nota')?.textContent).toBe('Faltou na resposta: 12.');
});

it('sem resultado gravado, diz como gerar', async () => {
  const { elemento } = await abrir(null);
  expect(elemento.textContent).toContain('npm run avaliar -- prova --gravar');
});
