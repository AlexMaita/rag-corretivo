import { NOMES_COMUNS } from './nomes.ts';

const RETIRADO = '[dado pessoal retirado]';
const PALAVRA_DE_NOME = String.raw`(?:\p{Lu}[\p{L}'’]+)`;
const LIGACAO = String.raw`(?:\s+(?:d[aeo]s?|e|D[AEO]S?|E))?`;
const NOME = String.raw`${PALAVRA_DE_NOME}(?:${LIGACAO}\s+${PALAVRA_DE_NOME})+`;

/** Padrões de documento e contato. O teste do corpus usa a mesma lista para varrer o que foi versionado. */
export const PADROES_PESSOAIS: Record<string, RegExp> = {
  cpf: /\b\d{3}\.?\d{3}\.?\d{3}\s?-\s?\d{2}\b/g,
  email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  telefone: /\(\s?0?\d{2}\s?\)\s?\d{4,5}[\s.-]?\d{4}(?:\s?\/\s?\d{4})?|\b0800[\s.-]?\d{3}[\s.-]?\d{4}\b|\b9?\d{4}-\d{4}\b/g,
  rg: /(?:\bRG|\bR\.G\.|\bC\.I\.R\.G\.|\bCI|identidade)(?:\s?\/?\s?RG)?\s*(?:sob\s*)?(?:n[.º°o\s]*)?\s*\d[\d.]{5,}-?\d?/gi,
};

const QUEM = String.raw`(?:Sr\.?|Sra\.?|[Ss]enhora?|[Pp]regoeir[oa]|[Pp]refeit[oa]|[Ss]ecretári[oa]|[Dd]iretora?|[Gg]estora?|[Ff]iscal|[Pp]residente)`;
const DEPOIS_DO_CARGO = new RegExp(String.raw`(${QUEM}(?:\s?\(\s?[aª]\s?\))?\.?(?:\s+Municipal)?\s*[:,.]?\s*(?:[oa]\s+)?(?:Sr\.?(?:\s?\(a\))?\.?\s*)?)(${NOME})(?=\s*[,.;\n]|\s+[-–]|\s+\p{Ll}|$)`, 'gu');
// Uma linha por vez: na assinatura, o nome fica em uma linha e o cargo na seguinte.
const NOME_NA_LINHA = new RegExp(NOME.replaceAll('\\s', ' '), 'gu');
const CARGO = /\s*\b(?:Prefeit[oa]|Secretári[oa]|Pregoeir[oa]|Diretora?|PREFEIT[OA]|SECRETÁRI[OA]|PREGOEIR[OA]|DIRETORA?)\b.*$/u;
const RESIDENCIA = /(residente\s+e\s+domiciliad[oa]\s+(?:à|a|na|no|em)\s+)[^;]{0,200}?(?=,?\s*(?:doravante|denominad|e,?\s+d[eo]\s+outro|resolvem))/gi;

// Nome de rua, praça ou escola é endereço público, não é dado de quem trabalha no órgão.
const LUGAR = /(?:\b(?:Rua|R\.|Av\.?|Avenida|Praça|Paço|Escola|CMEI|Creche|Colégio|Jardim|Vila|Rodovia|Travessa|Estrada|Ginásio|Centro|Conjunto|Bairro|Parque|Hospital|Unidade)\s[^\n,;]{0,45})$/i;
const NAO_E_PESSOA = /\b(?:Município|Prefeitura|Secretaria|Lei|Decreto|Edital|Pregão|Câmara|Contrat\p{L}+|Licita\p{L}+|Registro|Preços?|Empresa|Municipa\p{L}+|Estado|Nacional|Federal|Anexo|Termo|Portal|Fundo|Serviços?|Administra\p{L}+|Apoio|Oficial|Nossa|São|Santo|Santa|Fase|Prezad\p{L}+|Manutenção)\b/iu;

/** Troca nome, documento, endereço de residência e contato por um aviso. */
export function retirarDadosPessoais(texto: string): string {
  let limpo = texto.replace(RESIDENCIA, `$1${RETIRADO}`);
  for (const padrao of Object.values(PADROES_PESSOAIS)) limpo = limpo.replace(padrao, RETIRADO);
  limpo = limpo.replace(DEPOIS_DO_CARGO, (tudo, cargo: string, nome: string) => (NAO_E_PESSOA.test(nome) ? tudo : cargo + RETIRADO));
  return limpo.replace(NOME_NA_LINHA, (sequencia, posicao: number, inteiro: string) => {
    const nome = sequencia.replace(CARGO, '');
    return eNome(nome, inteiro.slice(Math.max(0, posicao - 60), posicao)) ? RETIRADO + sequencia.slice(nome.length) : sequencia;
  });
}

/** Nomes que sobraram no texto. Serve para o teste do corpus. */
export function acharNomes(texto: string): string[] {
  return [...texto.matchAll(NOME_NA_LINHA)]
    .map((achado) => ({ nome: achado[0].replace(CARGO, ''), antes: texto.slice(Math.max(0, achado.index - 60), achado.index) }))
    .filter(({ nome, antes }) => eNome(nome, antes))
    .map(({ nome }) => nome);
}

function eNome(sequencia: string, antes: string): boolean {
  if (LUGAR.test(antes) || LUGAR.test(`${antes}${sequencia.split(' ')[0]} `) || NAO_E_PESSOA.test(sequencia)) return false;
  return sequencia.split(/\s+/).some((palavra) => NOMES_COMUNS.has(simplificar(palavra)));
}

function simplificar(palavra: string): string {
  return palavra.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
