import { simplificar } from './texto.ts';

/** A regra do domínio, em código: o serviço informa o que está no edital e não aconselha. */

export const RECUSA =
  'Este serviço informa o que está escrito nos editais. Ele não diz se vale a pena participar, não sugere lance e não dá parecer jurídico. Para isso, procure um profissional. Posso responder, por exemplo, qual é o prazo de entrega ou quais documentos o edital exige.';

const PARTICIPAR = String.raw`(?:participar|entrar|disputar|concorrer|ofertar|oferecer|dar (?:um )?lance|desistir|investir)`;

// Os padrões leem o texto em minúsculas e sem acento.
const PEDIDOS = [
  /\bvale(?:ria)?\s+(?:muito\s+)?a\s+pena\b/,
  /\bcompensa(?:ria)?\b/,
  // "Como devo participar?" pede informação. "Devo participar?" pede opinião.
  new RegExp(String.raw`^(?!.*\b(?:como|onde|quando|quais|o que)\b).*\b(?:devo|deveria|devemos|deveriamos|convem|e melhor|minha empresa deve)\b.{0,40}\b${PARTICIPAR}`),
  /\b(?:que|qual|quanto)\b.{0,30}\b(?:lance|desconto|preco|valor)\b.{0,30}\b(?:devo|deveria|dou|dar|ofertar|oferecer|colocar|ganhar|vencer)\b/,
  /\b(?:recomenda|recomende|aconselha|sugere|sugira|me indica|indicaria|sua opiniao|o que voce acha)\b/,
  /\b(?:qual|quais)\b.{0,40}\b(?:mais vantajos[oa]|mais lucrativ[oa]|melhor para (?:mim|a minha|minha|nos)|mais facil de (?:ganhar|vencer))\b/,
  /\b(?:estrategia|chances?)\b.{0,30}\b(?:ganhar|vencer|lances?|disputa)\b/,
  /\b(?:e|seria)\s+(?:ilegal|abusiv[oa]|inconstitucional)\b/,
  /\bparecer\s+juridico\b/,
  /\b(?:consigo|da para|posso)\b.{0,30}\b(?:derrubar|anular)\b/,
];

const CONSELHOS = [
  /\b(?:recomendo|recomendamos|sugiro|sugerimos|aconselho|aconselhamos)\b/,
  /\bvale(?:ria)?\s+a\s+pena\b/,
  new RegExp(String.raw`\b(?:voce|voces|sua empresa)\s+(?:deve|deveria|devem|precisa)\s+${PARTICIPAR}`),
  new RegExp(String.raw`\b(?:e|seria)\s+(?:vantajoso|melhor|prudente|aconselhavel|recomendavel|interessante)\s+(?:para voce\s+)?(?:nao\s+)?${PARTICIPAR}`),
  /\b(?:boa|otima|excelente|grande)\s+(?:oportunidade|chance)\b/,
  /\b(?:lance|desconto|preco)\s+(?:ideal|recomendado|sugerido|competitivo)\b/,
  /\ba\s+(?:clausula|exigencia)\s+e\s+(?:ilegal|abusiva|inconstitucional)\b/,
];

/** A pergunta pede opinião. É barrada antes de gastar modelo. */
export function pedeConselho(pergunta: string): boolean {
  return PEDIDOS.some((padrao) => padrao.test(simplificar(pergunta)));
}

/** A resposta aconselha, mesmo com a instrução em contrário. É trocada inteira pela recusa. */
export function daConselho(resposta: string): boolean {
  return CONSELHOS.some((padrao) => padrao.test(simplificar(resposta)));
}
