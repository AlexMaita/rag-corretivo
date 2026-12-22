import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { lerConfig } from './config.ts';
import { criarMcp } from './mcp.ts';
import { montar } from './montar.ts';

// O protocolo usa a saída padrão. Aviso de biblioteca escrito nela quebraria a conversa.
console.log = console.error;

const { agente } = await montar(lerConfig(process.env));
serveStdio(() => criarMcp(agente));
