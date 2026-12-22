import { z } from 'zod';
import type { Buscar } from './canal.ts';
import { ErroExplicado } from './erros.ts';

const TEMPO_LIMITE_MS = 180_000;
const LOTE_DE_VETORES = 32;
export const DIMENSOES = 768;

export interface Servico {
  url: string;
  modelo: string;
  chave: string;
  urlDosVetores: string;
  modeloDosVetores: string;
}

/** Serviço usado nas gravações. O nome do modelo faz parte do pedido, então a demonstração precisa dele igual. */
export const SERVICO_LOCAL: Servico = {
  url: 'http://127.0.0.1:11434/v1',
  modelo: 'qwen3:4b-instruct',
  chave: '',
  urlDosVetores: 'http://127.0.0.1:11434/v1',
  modeloDosVetores: 'nomic-embed-text',
};

/** Serviço do .env, ou null quando ele está vazio e a demonstração deve usar as gravações. */
export function lerServico(env: NodeJS.ProcessEnv): Servico | null {
  const { LLM_BASE_URL: url, LLM_MODEL: modelo } = env;
  if (!url && !modelo) return null;
  if (!url || !modelo) throw new ErroExplicado('Preencha LLM_BASE_URL e LLM_MODEL juntos no .env, ou deixe os dois vazios.');
  return {
    url,
    modelo,
    chave: env.LLM_API_KEY ?? '',
    urlDosVetores: env.EMBEDDING_BASE_URL || url,
    modeloDosVetores: env.EMBEDDING_MODEL || SERVICO_LOCAL.modeloDosVetores,
  };
}

export interface Mensagem {
  role: 'system' | 'user';
  content: string;
}

export interface Lido<T> {
  /** Null quando o modelo fugiu do formato ou foi cortado. Quem chama decide o que fazer. */
  valor: T | null;
  tokens: { entrada: number; saida: number };
}

export interface Modelo {
  nome: string;
  perguntar<T extends z.ZodType>(pedido: { esquema: T; mensagens: Mensagem[]; maximo: number }): Promise<Lido<z.infer<T>>>;
  /** O nomic-embed-text foi treinado com prefixos diferentes para o documento e para a pergunta. */
  vetorizar(textos: string[], papel: 'documento' | 'pergunta'): Promise<number[][]>;
}

const RespostaDeTexto = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }).optional(),
});
const RespostaDeVetores = z.object({ data: z.array(z.object({ embedding: z.union([z.string(), z.array(z.number())]) })) });

/** Cliente mínimo do formato da OpenAI, que o Ollama também atende. */
export function criarModelo(servico: Servico, buscar: Buscar = fetch): Modelo {
  async function enviar(url: string, corpo: object): Promise<unknown> {
    const resposta = await buscar(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(servico.chave && { authorization: `Bearer ${servico.chave}` }) },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    }).catch((erro: Error) => {
      if (erro instanceof ErroExplicado) throw erro;
      throw new ErroExplicado(`O modelo não respondeu em ${new URL(url).origin}. Confira se o serviço está ligado e se LLM_BASE_URL está certo.`, { cause: erro });
    });
    if (!resposta.ok) throw new ErroExplicado(`O modelo respondeu com erro ${resposta.status}. Confira LLM_MODEL e LLM_API_KEY no .env.`, { cause: await resposta.text() });
    return resposta.json();
  }

  return {
    nome: servico.modelo,

    async perguntar({ esquema, mensagens, maximo }) {
      const dados = await enviar(`${servico.url}/chat/completions`, {
        model: servico.modelo,
        messages: mensagens,
        temperature: 0,
        seed: 7,
        max_tokens: maximo,
        response_format: { type: 'json_schema', json_schema: { name: 'resposta', strict: true, schema: z.toJSONSchema(esquema) } },
      });
      const { choices, usage } = RespostaDeTexto.parse(dados);
      const lido = esquema.safeParse(lerJson(choices[0]!.message.content ?? ''));
      return { valor: lido.success ? lido.data : null, tokens: { entrada: usage?.prompt_tokens ?? 0, saida: usage?.completion_tokens ?? 0 } };
    },

    async vetorizar(textos, papel) {
      const prefixo = papel === 'documento' ? 'search_document: ' : 'search_query: ';
      const vetores: number[][] = [];
      for (let inicio = 0; inicio < textos.length; inicio += LOTE_DE_VETORES) {
        const input = textos.slice(inicio, inicio + LOTE_DE_VETORES).map((texto) => prefixo + texto);
        const dados = await enviar(`${servico.urlDosVetores}/embeddings`, { model: servico.modeloDosVetores, input, encoding_format: 'base64' });
        vetores.push(...RespostaDeVetores.parse(dados).data.map(({ embedding }) => lerVetor(embedding)));
      }
      const errado = vetores.find((vetor) => vetor.length !== DIMENSOES);
      if (errado) throw new ErroExplicado(`O banco espera vetores de ${DIMENSOES} posições e ${servico.modeloDosVetores} devolveu ${errado.length}. Use nomic-embed-text em EMBEDDING_MODEL.`);
      return vetores;
    },
  };
}

/** Em base64 a gravação fica quatro vezes menor que em texto. Serviço que ignora o pedido manda a lista de números. */
function lerVetor(recebido: string | number[]): number[] {
  if (typeof recebido !== 'string') return recebido;
  const bytes = Buffer.from(recebido, 'base64');
  return Array.from({ length: bytes.length / 4 }, (_, posicao) => bytes.readFloatLE(posicao * 4));
}

function lerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}
