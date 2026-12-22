import type { Buscar } from '@rag/modelo';
import { parse } from 'node-html-parser';
import { z } from 'zod';
import { AGENTE, exigirSucesso, type Pagina, PAGINAS_POR_TERMO, type Provedor } from './provedor.ts';

const API = 'https://google.serper.dev/search';
const TAMANHO_MAXIMO = 2_000_000;

const Resultado = z.object({ organic: z.array(z.object({ title: z.string(), link: z.url() })).default([]) });

/** Busca do Google pelo Serper, com a chave de quem usa. Baixa cada página achada e tira o texto do HTML. */
export function criarSerper(chave: string, buscar: Buscar = fetch): Provedor {
  return {
    nome: 'Serper',
    async buscar(termo, sinal) {
      const resposta = await buscar(API, {
        method: 'POST',
        headers: { 'x-api-key': chave, 'content-type': 'application/json' },
        body: JSON.stringify({ q: termo, gl: 'br', hl: 'pt-br', num: PAGINAS_POR_TERMO }),
        signal: sinal,
      });
      const { organic } = Resultado.parse(await exigirSucesso(resposta, 'O Serper').json());
      const paginas = await Promise.all(organic.slice(0, PAGINAS_POR_TERMO).map(({ title, link }) => baixar(title, link, sinal)));
      return paginas.filter((pagina) => pagina !== null);
    },
  };

  /** Página fora do ar, em outro formato ou grande demais é pulada: as outras ainda servem. */
  async function baixar(titulo: string, endereco: string, sinal: AbortSignal): Promise<Pagina | null> {
    if (!endereco.startsWith('https://')) return null;
    const resposta = await buscar(endereco, { headers: { 'user-agent': AGENTE }, signal: sinal }).catch(() => null);
    if (!resposta?.ok || !resposta.headers.get('content-type')?.includes('text/html')) return null;
    if (Number(resposta.headers.get('content-length') ?? 0) > TAMANHO_MAXIMO) return null;
    return { titulo, endereco, texto: lerTexto(await resposta.text()) };
  }
}

/** Texto visível do HTML, sem menu, rodapé nem código. */
export function lerTexto(html: string): string {
  const documento = parse(html, { blockTextElements: { script: false, style: false, noscript: false } });
  for (const elemento of documento.querySelectorAll('nav, header, footer, aside, form')) elemento.remove();
  const conteudo = documento.querySelector('main') ?? documento.querySelector('article') ?? documento.querySelector('body') ?? documento;
  return conteudo.structuredText.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}
