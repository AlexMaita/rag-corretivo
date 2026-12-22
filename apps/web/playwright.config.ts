import { defineConfig } from '@playwright/test';

/** Sobe a tela de verdade, em modo demonstração, e usa o Chrome instalado no computador. */
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 30_000,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4221', channel: 'chrome', locale: 'pt-BR' },
  webServer: {
    command: 'node apps/api/src/ligar.ts',
    cwd: '../..',
    url: 'http://127.0.0.1:4221/api/saude',
    timeout: 180_000,
    // Sem o .env: o teste usa as gravações mesmo no computador de quem ligou um modelo.
    env: { LLM_BASE_URL: '', LLM_MODEL: '', BANCO_URL: '', LIMITE_POR_MINUTO: '100' },
  },
});
