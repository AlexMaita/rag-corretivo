import type { Buscar } from '@rag/modelo';
import { z } from 'zod';
import { AGENTE, ErroDoServico, exigirSucesso, type Pagina, PAGINAS_POR_TERMO, type Provedor } from './provedor.ts';

const API = 'https://pt.wikipedia.org/w/api.php';

const Busca = z.object({ query: z.object({ search: z.array(z.object({ pageid: z.number() })) }) });
const Artigo = z.object({ query: z.object({ pages: z.array(z.object({ title: z.string(), fullurl: z.url(), extract: z.string().default('') })) }) });

/** Wikipédia em português pela API do MediaWiki. Não pede chave. */
export function criarWikipedia(buscar: Buscar = fetch): Provedor {
  async function chamar(parametros: Record<string, string>, sinal: AbortSignal): Promise<unknown> {
    const consulta = new URLSearchParams({ format: 'json', formatversion: '2', action: 'query', ...parametros });
    const resposta = await buscar(`${API}?${consulta}`, { headers: { 'user-agent': AGENTE }, signal: sinal });
    // Com a busca sobrecarregada, a API responde 200 e avisa neste cabeçalho.
    const erro = resposta.headers.get('mediawiki-api-error');
    if (erro) throw new ErroDoServico('A Wikipédia', resposta, erro);
    return exigirSucesso(resposta, 'A Wikipédia').json();
  }

  async function procurar(expressao: string, sinal: AbortSignal): Promise<number[]> {
    const { query } = Busca.parse(await chamar({ list: 'search', srsearch: expressao, srlimit: String(PAGINAS_POR_TERMO) }, sinal));
    return query.search.map(({ pageid }) => pageid);
  }

  return {
    nome: 'Wikipédia',
    async buscar(termo, sinal) {
      const comTodas = await procurar(termo, sinal);
      // "Tabela SINAPI" não acha nada, porque o artigo não usa a palavra tabela. Aceitando qualquer uma, a mais rara decide.
      const artigos = comTodas.length > 0 ? comTodas : await procurar(termo.split(/\s+/).join(' OR '), sinal);
      const paginas: Pagina[] = [];
      // A API só devolve o texto inteiro de um artigo por pedido.
      for (const pageid of artigos) {
        const artigo = Artigo.parse(await chamar({ prop: 'extracts|info', inprop: 'url', explaintext: '1', pageids: String(pageid) }, sinal));
        paginas.push(...artigo.query.pages.map(({ title, fullurl, extract }) => ({ titulo: `${title} (Wikipédia)`, endereco: fullurl, texto: extract })));
      }
      return paginas;
    },
  };
}
