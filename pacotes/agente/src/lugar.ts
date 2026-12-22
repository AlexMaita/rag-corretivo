import { simplificar } from './texto.ts';

interface EditalConhecido {
  id: string;
  municipio: string;
  pregao: string;
}

// "prefeitura de Londrina", "município do Rio Bonito", "edital de Foz do Iguaçu", "pregão 12/2026 de Maringá".
const MUNICIPIO_CITADO =
  /(?:munic[íi]pio|prefeitura(?: municipal)?|cidade|câmara(?: municipal)?|edital|licitação|pregão(?: eletrônico)?)(?: (?:n[º°.]? ?)?\d+\/\d{4})? (?:de|do|da|em) (\p{Lu}[\p{L}'-]+(?: (?:(?:de|do|da|dos|das) )?\p{Lu}[\p{L}'-]+)*)/u;
const PREGAO_CITADO = /\b0*(\d{1,3}\/20\d{2})\b/;

export interface LugarCitado {
  edital: string | null;
  foraDoCorpus: string | null;
}

/** Descobre de qual edital é a pergunta, ou se ela cita um lugar que o corpus não tem. */
export function acharLugar(pergunta: string, editais: EditalConhecido[]): LugarCitado {
  const texto = simplificar(pergunta);
  const conhecido = editais.find(({ municipio }) => new RegExp(`\\b${simplificar(municipio)}\\b`).test(texto));
  const pregao = pergunta.match(PREGAO_CITADO)?.[1];
  const peloNumero = editais.find((edital) => edital.pregao === pregao);
  if (conhecido || peloNumero) return { edital: (conhecido ?? peloNumero)!.id, foraDoCorpus: null };
  return { edital: null, foraDoCorpus: pergunta.match(MUNICIPIO_CITADO)?.[1] ?? null };
}
