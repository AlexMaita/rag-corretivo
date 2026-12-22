import { Component, computed, input, linkedSignal } from '@angular/core';
import type { Edital, Evento } from '@rag/contratos';
import { ETAPAS } from '../textos';
import { descreverPasso, preverProxima } from './percurso';

/** Régua do percurso: uma marca por etapa concluída, com o veredito e o tempo. */
@Component({
  selector: 'rag-regua',
  template: `
    <section aria-label="Percurso da resposta">
      <ol class="regua" [class.vazia]="passos().length === 0 && !ocupada()">
        @for (passo of passos(); track $index) {
          <li [class.desvio]="passo.desvio">
            <button type="button" [attr.aria-pressed]="$index === escolhido()" (click)="escolhido.set($index)">
              <span class="etapa">{{ passo.nome }}</span>
              <span class="resumo">{{ passo.resumo }}</span>
              <span class="tempo">{{ passo.tempo }}</span>
            </button>
          </li>
        }
        @if (ocupada()) {
          <li class="andando"><span class="etapa">{{ proxima() }}</span><span class="resumo">em andamento</span></li>
        } @else if (passos().length === 0) {
          @for (nome of previstas; track nome) {
            <li><span class="etapa">{{ nome }}</span></li>
          }
        }
      </ol>
      @if (aberto(); as passo) {
        <div class="detalhe-da-regua">
          <h2>{{ passo.nome }}</h2>
          <ul>
            @for (linha of passo.detalhes; track $index) {
              <li>{{ linha }}</li>
            }
          </ul>
        </div>
      }
      <p class="so-leitor" role="status">{{ situacao() }}</p>
    </section>
  `,
})
export class Regua {
  readonly eventos = input.required<Evento[]>();
  readonly editais = input<Edital[]>([]);
  readonly ocupada = input(false);

  protected readonly previstas = Object.values(ETAPAS);
  protected readonly passos = computed(() => this.eventos().map((evento) => descreverPasso(evento, this.editais())));
  protected readonly proxima = computed(() => preverProxima(this.eventos().at(-1)));

  /** Abre sozinha a avaliação que mandou buscar na web e, se não houve, a etapa de avaliar ou a mais recente. */
  protected readonly escolhido = linkedSignal(() => {
    const eventos = this.eventos();
    const desvio = eventos.findLastIndex((evento) => evento.etapa === 'avaliar' && !evento.basta);
    const avaliacao = eventos.findLastIndex(({ etapa }) => etapa === 'avaliar');
    return [desvio, avaliacao, eventos.length - 1].find((posicao) => posicao >= 0) ?? -1;
  });
  protected readonly aberto = computed(() => this.passos()[this.escolhido()]);
  protected readonly situacao = computed(() => {
    if (this.ocupada()) return `Em andamento: ${this.proxima()}.`;
    const ultimo = this.passos().at(-1);
    return ultimo ? `Percurso concluído: ${ultimo.resumo}.` : '';
  });
}
