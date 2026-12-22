import { computed, Injectable, signal } from '@angular/core';
import type { Evento, Fonte, Problema, Resposta } from '@rag/contratos';
import { lerFluxo } from './fluxo';

const SEM_CONEXAO: Problema = { type: 'about:blank', title: 'A API não respondeu', status: 0, detail: 'Confira se o terminal com npm run tela continua aberto e pergunte de novo.' };

/** Pergunta em curso: o percurso, a resposta e a fonte aberta na folha. */
@Injectable({ providedIn: 'root' })
export class Consulta {
  readonly pergunta = signal('');
  readonly eventos = signal<Evento[]>([]);
  readonly problema = signal<Problema | null>(null);
  readonly ocupada = signal(false);
  readonly #numero = signal(1);
  #controle = new AbortController();

  readonly resposta = computed<Resposta | null>(() => {
    const ultimo = this.eventos().at(-1);
    return ultimo?.etapa === 'conferir' ? ultimo.resposta : null;
  });
  readonly fonte = computed<Fonte | null>(() => this.resposta()?.fontes.find((fonte) => fonte.numero === this.#numero()) ?? null);

  abrirFonte(numero: number): void {
    this.#numero.set(numero);
  }

  /** Uma pergunta nova cancela a anterior. */
  async perguntar(pergunta: string): Promise<void> {
    this.#controle.abort();
    const controle = (this.#controle = new AbortController());
    this.pergunta.set(pergunta);
    this.eventos.set([]);
    this.problema.set(null);
    this.#numero.set(1);
    this.ocupada.set(true);
    try {
      const resposta = await fetch('/api/perguntas', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pergunta }),
        signal: controle.signal,
      });
      if (!resposta.ok || !resposta.body) {
        this.problema.set(await resposta.json());
        return;
      }
      for await (const { tipo, dados } of lerFluxo(resposta.body)) {
        if (tipo === 'etapa') this.eventos.update((antes) => [...antes, dados as Evento]);
        if (tipo === 'erro') this.problema.set(dados as Problema);
      }
    } catch {
      if (!controle.signal.aborted) this.problema.set(SEM_CONEXAO);
    } finally {
      if (!controle.signal.aborted) this.ocupada.set(false);
    }
  }
}
