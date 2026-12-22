import { fileURLToPath } from 'node:url';
import { type Agente, criarAgente, criarSerper, criarWikipedia, umaPorVez } from '@rag/agente';
import { type Acervo, prepararAcervo } from '@rag/banco';
import type { Edital } from '@rag/contratos';
import { aoVivo, type Canal, lerDataDaGravacao, repetir, SERVICO_LOCAL } from '@rag/modelo';
import type { Config } from './config.ts';

export const GRAVACOES = fileURLToPath(new URL('../../../gravacoes/demonstracao.json', import.meta.url));

/** O que a tela mostra sobre de onde vêm as respostas. */
export interface Situacao {
  modo: 'demonstracao' | 'ao-vivo';
  modelo: string;
  banco: string;
  gravadoEm: string | null;
}

export interface Montagem {
  acervo: Acervo;
  editais: Edital[];
  agente: Agente;
  situacao: Situacao;
  fechar(): Promise<void>;
}

/** Liga banco, modelo e busca. A API HTTP e o MCP por stdio partem daqui. */
export async function montar({ bancoUrl, serperChave, servico }: Pick<Config, 'bancoUrl' | 'serperChave' | 'servico'>): Promise<Montagem> {
  const { acervo, motor, fechar } = await prepararAcervo(bancoUrl);
  const editais = await acervo.listarEditais();
  const criarProvedor = ({ buscar }: Canal) => (servico && serperChave ? criarSerper(serperChave, buscar) : criarWikipedia(buscar));
  const agente = criarAgente({ acervo, editais, servico: servico ?? SERVICO_LOCAL, abrirCanal: servico ? aoVivo : repetir(GRAVACOES), criarProvedor });
  return {
    acervo,
    editais,
    agente: servico ? agente : umaPorVez(agente, acervo),
    situacao: { modo: servico ? 'ao-vivo' : 'demonstracao', modelo: (servico ?? SERVICO_LOCAL).modelo, banco: motor, gravadoEm: servico ? null : lerDataDaGravacao(GRAVACOES) },
    fechar,
  };
}
