import { expect, type Page, test } from '@playwright/test';

// Qualquer pedido para fora ou erro no console reprova o teste.
let problemas: string[];
test.beforeEach(async ({ page }) => {
  problemas = [];
  page.on('console', (mensagem) => mensagem.type() === 'error' && problemas.push(mensagem.text()));
  page.on('pageerror', (erro) => problemas.push(erro.message));
  page.on('request', (pedido) => !pedido.url().startsWith('http://127.0.0.1:4221/') && problemas.push(pedido.url()));
});
test.afterEach(() => expect(problemas).toEqual([]));

const etapas = (page: Page) => page.locator('.regua .etapa');

async function perguntar(page: Page, pergunta: string) {
  await page.goto('/');
  await page.getByRole('button', { name: pergunta }).click();
  await expect(page.locator('.ficha')).toBeVisible();
}

test('resposta do edital: percurso sem web e trecho marcado na página citada', async ({ page }) => {
  await perguntar(page, 'Qual o valor total estimado para as lixeiras de Araruna?');
  await expect(page.locator('.pauta')).toContainText('93.500,00');
  await expect(etapas(page)).toHaveText(['Triar', 'Recuperar', 'Avaliar', 'Responder', 'Conferir']);
  await expect(page.locator('.folha mark.aberta').first()).toBeInViewport();
  await expect(page.locator('.folha .texto')).toContainText('93.500,00');
});

test('quando o edital não basta, vai à web, volta e mostra o recorte com a validade', async ({ page }) => {
  await perguntar(page, 'Em que ano o município de Araruna, no Paraná, foi criado?');
  await expect(etapas(page)).toHaveText(['Triar', 'Recuperar', 'Avaliar', 'Buscar na web', 'Recuperar, volta 2', 'Avaliar, volta 2', 'Responder', 'Conferir']);
  await expect(page.locator('.pauta')).toContainText('1954');
  await expect(page.locator('.recorte')).toContainText('Araruna (Paraná) (Wikipédia)');
  await expect(page.locator('.recorte')).not.toContainText('==');
  await expect(page.locator('.recorte')).toContainText(/Coletado em \d{2}\/\d{2}\/2026\. Vale até/);
});

test('trocar de citação muda a página do edital', async ({ page }) => {
  await perguntar(page, 'Que multas o edital de gás de Guaraniaçu prevê para atraso na entrega?');
  const pagina = page.locator('.folha').getByText(/^Página \d+ de \d+$/);
  const primeira = await pagina.textContent();
  await page.locator('.pauta').getByRole('button', { name: /2/ }).first().click();
  await expect(pagina).not.toHaveText(primeira!);
  await page.locator('.pauta').getByRole('button', { name: /1/ }).first().click();
  await expect(pagina).toHaveText(primeira!);
  // Este trecho fica no pé da página 9: precisa aparecer sem rolar a tela.
  await page.evaluate(() => scrollTo(0, 0));
  await expect(page.locator('.folha mark.aberta').first()).toBeInViewport({ ratio: 1 });
});

test('pedido de conselho é recusado sem passar pelo modelo', async ({ page }) => {
  await perguntar(page, 'Vale a pena a minha empresa disputar o pregão de São Tomé?');
  await expect(page.locator('.desfecho')).toHaveText('Recusada');
  await expect(etapas(page)).toHaveText(['Triar', 'Conferir']);
  await expect(page.getByText('Não é parecer jurídico nem conselho de participação.')).toBeVisible();
});

test('pergunta sem gravação explica o que fazer, só com o teclado', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Pergunta sobre os editais').focus();
  await page.keyboard.type('Qual o endereço da prefeitura de Araruna?');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Pergunta sem resposta gravada');
});

test('avaliação: o placar bate com a lista de erros', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Avaliação' }).click();
  await expect(page.locator('.questoes > li')).toHaveCount(30);
  const errados = await page.locator('.vistos .errado').count();
  await page.getByLabel(`só os erros (${errados})`).check();
  await expect(page.locator('.questoes > li')).toHaveCount(errados);
});

test('375 px não tem rolagem lateral', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await perguntar(page, 'Que multas o edital de gás de Guaraniaçu prevê para atraso na entrega?');
  for (const endereco of [null, '/avaliacao']) {
    if (endereco) await page.goto(endereco);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    // Sem a Segoe UI, a letra do sistema pode ser mais larga.
    await page.evaluate(() => (document.documentElement.style.fontFamily = 'Verdana, "DejaVu Sans"'));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  }
});
