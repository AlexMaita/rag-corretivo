import type { Agente } from '@rag/agente';
import { Desfecho, Pergunta, Referencia, type Resposta } from '@rag/contratos';
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { descreverErro } from './problemas.ts';

const Saida = z.object({ desfecho: Desfecho, texto: z.string(), referencias: z.array(Referencia), avisos: z.array(z.string()) });

/** Servidor MCP com uma ferramenta, sobre o mesmo agente da tela. */
export function criarMcp(agente: Agente): McpServer {
  const servidor = new McpServer({ name: 'rag-corretivo', version: '1.0.0' });
  servidor.registerTool(
    'perguntar_aos_editais',
    {
      description:
        'Responde perguntas sobre seis editais de pregão do Paraná (Araruna, Atalaia, Guaraniaçu, Japurá, Palmeira e São Tomé), com página e data de publicação. Se os editais não bastam, busca na web. Informa e não aconselha: recusa pergunta sobre participar, lance ou legalidade.',
      inputSchema: Pergunta,
      outputSchema: Saida,
    },
    async ({ pergunta }) => {
      try {
        const saida = resumir(await responder(agente, pergunta));
        return { content: [{ type: 'text', text: escrever(saida) }], structuredContent: saida };
      } catch (erro) {
        return { content: [{ type: 'text', text: descreverErro(erro).detail }], isError: true };
      }
    },
  );
  return servidor;
}

async function responder(agente: Agente, pergunta: string): Promise<Resposta> {
  let resposta: Resposta | undefined;
  for await (const evento of agente.perguntar(pergunta)) if (evento.etapa === 'conferir') resposta = evento.resposta;
  if (!resposta) throw new Error('O grafo terminou sem resposta.');
  return resposta;
}

function resumir({ desfecho, frases, referencias, avisos }: Resposta): z.infer<typeof Saida> {
  const texto = frases.map((frase) => frase.texto + frase.fontes.map((numero) => ` [${numero}]`).join('')).join(' ');
  return { desfecho, texto, referencias, avisos };
}

function escrever({ texto, referencias, avisos }: z.infer<typeof Saida>): string {
  const fontes = referencias.map(({ numeros, titulo, detalhe, endereco }) => `[${numeros.join(', ')}] ${titulo}, ${detalhe}. ${endereco}`);
  return [texto, ...avisos, ...fontes].join('\n');
}
