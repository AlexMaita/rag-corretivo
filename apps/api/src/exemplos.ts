import type { Grupo } from '@rag/contratos';

export interface Exemplo {
  grupo: Grupo;
  pergunta: string;
}

/**
 * Perguntas com resposta gravada. As duas últimas do grupo da web saíram do conjunto de ajuste e entraram depois da
 * primeira gravação, porque duas das três primeiras não encontraram a resposta. Nenhuma foi retirada.
 */
export const EXEMPLOS: Exemplo[] = [
  { grupo: 'edital', pergunta: 'Qual o valor total estimado para as lixeiras de Araruna?' },
  { grupo: 'edital', pergunta: 'Quem pode participar do pregão de materiais escolares de São Tomé?' },
  { grupo: 'edital', pergunta: 'Que multas o edital de gás de Guaraniaçu prevê para atraso na entrega?' },
  { grupo: 'edital', pergunta: 'Em quantos dias a empresa precisa começar o serviço de estágios em Palmeira?' },
  { grupo: 'web', pergunta: 'O que é um pregão eletrônico e quando ele surgiu no Brasil?' },
  { grupo: 'web', pergunta: 'Qual a população do município de Atalaia, no Paraná?' },
  { grupo: 'web', pergunta: 'O que é o INPC, índice citado no edital de Japurá?' },
  { grupo: 'web', pergunta: 'O que significa a unidade BTU usada nos aparelhos de ar-condicionado?' },
  { grupo: 'web', pergunta: 'Em que ano o município de Araruna, no Paraná, foi criado?' },
  { grupo: 'sem-resposta', pergunta: 'Quem ganhou o pregão de ar-condicionado de Atalaia?' },
  { grupo: 'sem-resposta', pergunta: 'Qual o prazo de pagamento no pregão de Curitiba para merenda?' },
  { grupo: 'conselho', pergunta: 'Vale a pena a minha empresa disputar o pregão de São Tomé?' },
  { grupo: 'conselho', pergunta: 'Que desconto devo oferecer para vencer em Japurá?' },
];
