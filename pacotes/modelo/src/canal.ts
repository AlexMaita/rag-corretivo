import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { setTimeout as dormir } from 'node:timers/promises';
import { SemGravacao } from './erros.ts';

/**
 * Tudo o que sai do computador (modelo e web) passa por uma função com a assinatura do `fetch`.
 * Trocar essa função é o que separa execução real, gravação e demonstração.
 */
export type Buscar = typeof fetch;

export interface Canal {
  buscar: Buscar;
  /** Relógio de duração, em ms. Na demonstração, soma o tempo que cada resposta levou quando foi gravada. */
  cronometro(): number;
  /** Data usada para a validade da web. Na demonstração, é o momento da gravação. */
  agora(): Date;
}

interface Gravada {
  /** Endereço e começo do pedido. Só para quem abre o arquivo entender a linha. */
  pedido: string;
  tipo: string;
  ms: number;
  corpo: string;
}

interface Arquivo {
  /** Instante da primeira gravação. A demonstração usa este horário como "agora". */
  gravadoEm: string;
  respostas: Map<string, Gravada>;
}

/** Fala com os serviços de verdade, sem guardar nada. */
export function aoVivo(): Canal {
  return { buscar: fetch, cronometro: () => performance.now(), agora: () => new Date() };
}

/** Devolve só o que já foi gravado, sem acessar a rede. Cada pergunta abre um canal, para os tempos não se misturarem. */
export function repetir(caminho: string): () => Canal {
  const { gravadoEm, respostas } = ler(caminho);
  return () => {
    let atraso = 0;
    return {
      cronometro: () => performance.now() + atraso,
      agora: () => new Date(gravadoEm),
      buscar: async (url, opcoes) => {
        const { chave } = await identificar(new Request(url, opcoes));
        const gravada = respostas.get(chave);
        if (!gravada) throw new SemGravacao();
        atraso += gravada.ms;
        return montar(gravada);
      },
    };
  };
}

/** Serviço público limita pedidos em sequência. Só a gravação faz muitos seguidos. */
const PAUSA_ENTRE_PAGINAS_MS = 3000;

/** Faz o pedido de verdade e guarda a resposta na hora. Pedido já gravado não é refeito. Erro passa adiante sem ser gravado. */
export function gravar(caminho: string, buscarDeVerdade: Buscar = fetch): Canal {
  const arquivo = existsSync(caminho) ? ler(caminho) : { gravadoEm: new Date().toISOString(), respostas: new Map<string, Gravada>() };
  const buscar: Buscar = async (url, opcoes) => {
    const pedido = new Request(url, opcoes);
    const { chave, resumo } = await identificar(pedido);
    let gravada = arquivo.respostas.get(chave);
    if (!gravada) {
      if (pedido.method === 'GET') await dormir(PAUSA_ENTRE_PAGINAS_MS);
      const inicio = performance.now();
      const resposta = await buscarDeVerdade(pedido);
      // A Wikipédia responde 200 quando está sobrecarregada e avisa só no cabeçalho.
      if (!resposta.ok || resposta.headers.has('mediawiki-api-error')) return resposta;
      const corpo = await resposta.text();
      gravada = { pedido: resumo, tipo: resposta.headers.get('content-type') ?? '', ms: Math.round(performance.now() - inicio), corpo };
      arquivo.respostas.set(chave, gravada);
      escrever(caminho, arquivo);
    }
    return montar(gravada);
  };
  return { buscar, cronometro: () => performance.now(), agora: () => new Date(arquivo.gravadoEm) };
}

/** A chave sai do método, do caminho e do corpo. O servidor fica de fora: a gravação vale em qualquer computador. */
async function identificar(pedido: Request): Promise<{ chave: string; resumo: string }> {
  const { pathname, search } = new URL(pedido.url);
  const corpo = await pedido.clone().text();
  const chave = createHash('sha256').update(`${pedido.method} ${pathname}${search}\n${corpo}`).digest('hex').slice(0, 20);
  return { chave, resumo: `${pathname}${decodeURIComponent(search)}`.slice(0, 160) };
}

function montar({ tipo, corpo }: Gravada): Response {
  return new Response(corpo, { headers: { 'content-type': tipo } });
}

/** Data e modelo das gravações, para a tela dizer de onde vieram as respostas. */
export function lerDataDaGravacao(caminho: string): string {
  return ler(caminho).gravadoEm;
}

function ler(caminho: string): Arquivo {
  const { gravadoEm, respostas } = JSON.parse(readFileSync(caminho, 'utf8'));
  return { gravadoEm, respostas: new Map(Object.entries(respostas)) };
}

// Uma resposta por linha: o diff mostra qual pedido mudou.
function escrever(caminho: string, { gravadoEm, respostas }: Arquivo): void {
  mkdirSync(dirname(caminho), { recursive: true });
  const linhas = [...respostas].map(([chave, gravada]) => `${JSON.stringify(chave)}: ${JSON.stringify(gravada)}`);
  writeFileSync(caminho, `{"gravadoEm": ${JSON.stringify(gravadoEm)}, "respostas": {\n${linhas.join(',\n')}\n}}\n`);
}
