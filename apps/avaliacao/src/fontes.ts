import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const PASTA = new URL('../../../gravacoes/', import.meta.url);
const LISTA = new URL('FONTES.md', PASTA);

const Gravacao = z.object({ respostas: z.record(z.string(), z.object({ pedido: z.string(), corpo: z.string() })) });
const Artigo = z.object({ query: z.object({ pages: z.array(z.object({ title: z.string(), fullurl: z.url() })) }) });

/** Artigos da Wikipédia guardados nas gravações. A licença deles pede crédito um por um. */
export function acharArtigos(): Map<string, string> {
  const artigos = new Map<string, string>();
  for (const arquivo of readdirSync(PASTA).filter((nome) => nome.endsWith('.json'))) {
    const lido = Gravacao.safeParse(JSON.parse(readFileSync(new URL(arquivo, PASTA), 'utf8')));
    for (const { pedido, corpo } of Object.values(lido.data?.respostas ?? {})) {
      if (!pedido.includes('prop=extracts')) continue;
      for (const { title, fullurl } of Artigo.parse(JSON.parse(corpo)).query.pages) artigos.set(fullurl, title);
    }
  }
  return new Map([...artigos].sort(([, a], [, b]) => a.localeCompare(b, 'pt-BR')));
}

export function lerLista(): string {
  return readFileSync(LISTA, 'utf8');
}

export function montarLista(): string {
  const linhas = [...acharArtigos()].map(([endereco, titulo]) => `- [${titulo}](${endereco})`);
  return `# Textos da Wikipédia nas gravações

Os arquivos desta pasta guardam o texto dos artigos abaixo, em português, como a API da Wikipédia devolveu em 22/12/2026. O texto é dos autores da Wikipédia, com licença [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br), e continua com ela. A licença MIT do repositório vale para o código. O histórico de cada artigo mostra quem escreveu.

A formatação foi tirada pela própria API. Lista gerada por \`npm run fontes\`.

${linhas.join('\n')}
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(LISTA, montarLista());
  console.log(`${acharArtigos().size} artigos em gravacoes/FONTES.md`);
}
