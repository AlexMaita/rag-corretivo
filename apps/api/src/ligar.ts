import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Avaliacao } from '@rag/contratos';
import { ErroExplicado } from '@rag/modelo';
import { lerConfig } from './config.ts';
import { EXEMPLOS } from './exemplos.ts';
import { criarMetricas } from './metricas.ts';
import { montar } from './montar.ts';
import { observar } from './observar.ts';
import { Orcamento } from './orcamento.ts';
import { criarRastreio } from './rastreio.ts';
import { criarServidor } from './servidor.ts';

const RAIZ = fileURLToPath(new URL('../../../', import.meta.url));
const TELA = `${RAIZ}apps/web/dist/web/browser`;
const RESULTADO = `${RAIZ}gravacoes/resultado-prova.json`;
const PAUSA_NA_DEMONSTRACAO_MS = 700;

try {
  await ligar();
} catch (erro) {
  const ocupada = (erro as NodeJS.ErrnoException).code === 'EADDRINUSE';
  if (ocupada) console.error('A porta está ocupada. Feche o outro programa ou escolha outra em PORTA_DA_TELA.');
  else console.error(erro instanceof ErroExplicado ? erro.message : erro);
  process.exit(1);
}

async function ligar(): Promise<void> {
  const config = lerConfig(process.env);
  if (!existsSync(`${TELA}/index.html`)) {
    console.log('Primeira vez: compilando a tela. Leva cerca de um minuto.');
    execFileSync('npm', ['run', 'build', '-w', '@rag/web'], { cwd: RAIZ, stdio: 'inherit', shell: process.platform === 'win32' });
  }
  console.log('Preparando o banco com os editais...');
  const montagem = await montar(config);
  const metricas = criarMetricas();
  const rastreio = config.langfuse && criarRastreio(config.langfuse, montagem.situacao.modelo);
  const servidor = await criarServidor({
    ...montagem,
    agente: observar(montagem.agente, { metricas, orcamento: new Orcamento(config.orcamentoDiario), rastreio }),
    metricas,
    exemplos: EXEMPLOS,
    avaliacao: existsSync(RESULTADO) ? Avaliacao.parse(JSON.parse(readFileSync(RESULTADO, 'utf8'))) : null,
    limitePorMinuto: config.limitePorMinuto,
    pausaMaximaMs: montagem.situacao.modo === 'demonstracao' ? PAUSA_NA_DEMONSTRACAO_MS : 0,
    tela: TELA,
  });
  await servidor.listen({ port: config.porta, host: config.endereco });
  const origem = montagem.situacao.modo === 'demonstracao' ? 'respostas gravadas, sem modelo' : `modelo ${montagem.situacao.modelo}`;
  console.log(`Tela em http://127.0.0.1:${config.porta} (${origem}, banco ${montagem.situacao.banco}). Ctrl+C encerra.`);
  for (const sinal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(sinal, async () => {
      await servidor.close();
      await montagem.fechar();
      process.exit(0);
    });
  }
}
