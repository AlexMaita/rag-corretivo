import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { setTimeout as esperar } from 'node:timers/promises';
import { getDocumentProxy } from 'unpdf';
import { z } from 'zod';
import { limparPaginas } from './limpar.ts';
import { retirarDadosPessoais } from './privacidade.ts';
import type { Edital, Fonte } from './tipos.ts';

const PASTA = new URL('../dados/', import.meta.url);
const CACHE = new URL('../.cache/', import.meta.url);
const PAUSA_MS = 1000;

const Contratacao = z.object({
  objetoCompra: z.string(),
  dataPublicacaoPncp: z.string(),
  orgaoEntidade: z.object({ razaoSocial: z.string() }),
  unidadeOrgao: z.object({ municipioNome: z.string() }),
});

/** Baixa os editais de dados/fontes.json e grava só o texto limpo. O PDF fica na pasta de cache, fora do repositório. */
async function baixarTudo(): Promise<void> {
  mkdirSync(CACHE, { recursive: true });
  mkdirSync(new URL('editais/', PASTA), { recursive: true });
  const fontes: Fonte[] = JSON.parse(readFileSync(new URL('fontes.json', PASTA), 'utf8'));
  for (const fonte of fontes) {
    const edital = await montarEdital(fonte);
    writeFileSync(new URL(`editais/${fonte.id}.json`, PASTA), JSON.stringify(edital, null, 1) + '\n');
    console.log(`${fonte.id}: ${edital.paginas.length} páginas, ${edital.paginas.join('').length} caracteres`);
  }
}

async function montarEdital(fonte: Fonte): Promise<Edital> {
  const { id, cnpj, ano, sequencial, pregao, assunto } = fonte;
  const arquivo = `https://pncp.gov.br/pncp-api/v1/orgaos/${cnpj}/compras/${ano}/${sequencial}/arquivos/${fonte.arquivo}`;
  const dados = await comCache(`${id}.json`, `https://pncp.gov.br/api/consulta/v1/orgaos/${cnpj}/compras/${ano}/${sequencial}`);
  const pdf = await comCache(`${id}.pdf`, arquivo);
  const contratacao = Contratacao.parse(JSON.parse(dados.toString('utf8')));
  const paginas = limparPaginas(await lerPaginas(pdf)).map(retirarDadosPessoais);
  if (paginas.join('').length < paginas.length * 200) throw new Error(`O PDF de ${id} quase não tem texto. Deve ser escaneado: escolha outro em dados/fontes.json.`);
  return {
    id,
    municipio: contratacao.unidadeOrgao.municipioNome,
    orgao: contratacao.orgaoEntidade.razaoSocial,
    pregao,
    assunto,
    objeto: retirarDadosPessoais(contratacao.objetoCompra.replace(/\s+/g, ' ').trim()),
    publicadoEm: contratacao.dataPublicacaoPncp.slice(0, 10),
    pagina: `https://pncp.gov.br/app/editais/${cnpj}/${ano}/${sequencial}`,
    arquivo,
    baixadoEm: statSync(new URL(`${id}.pdf`, CACHE)).mtime.toISOString().slice(0, 10),
    paginas,
  };
}

async function comCache(nome: string, url: string): Promise<Buffer> {
  const caminho = new URL(nome, CACHE);
  if (existsSync(caminho)) return readFileSync(caminho);
  await esperar(PAUSA_MS);
  const resposta = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!resposta.ok) throw new Error(`O PNCP respondeu ${resposta.status} em ${url}. Espere alguns minutos e rode de novo: o que já baixou fica guardado.`);
  const conteudo = Buffer.from(await resposta.arrayBuffer());
  writeFileSync(caminho, conteudo);
  return conteudo;
}

async function lerPaginas(pdf: Buffer): Promise<string[]> {
  const documento = await getDocumentProxy(new Uint8Array(pdf));
  const paginas: string[] = [];
  for (let numero = 1; numero <= documento.numPages; numero++) {
    const { items } = await (await documento.getPage(numero)).getTextContent();
    paginas.push(items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : '')).join(''));
  }
  return paginas;
}

await baixarTudo();
