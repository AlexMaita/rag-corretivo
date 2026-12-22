import { Component, computed, input, output } from '@angular/core';
import type { Grupo } from '@rag/contratos';
import { GRUPOS } from '../textos';

export interface Exemplo {
  grupo: Grupo;
  pergunta: string;
}

@Component({
  selector: 'rag-exemplos',
  template: `
    <section class="exemplos" aria-labelledby="titulo-dos-exemplos">
      <h2 id="titulo-dos-exemplos">Perguntas prontas</h2>
      @for (grupo of grupos(); track grupo.nome) {
        <h3>{{ grupo.nome }}</h3>
        <ul>
          @for (pergunta of grupo.perguntas; track pergunta) {
            <li><button type="button" [disabled]="ocupada()" [attr.aria-current]="pergunta === atual() || null" (click)="escolheu.emit(pergunta)">{{ pergunta }}</button></li>
          }
        </ul>
      }
    </section>
  `,
})
export class Exemplos {
  readonly exemplos = input.required<Exemplo[]>();
  readonly atual = input('');
  readonly ocupada = input(false);
  readonly escolheu = output<string>();

  protected readonly grupos = computed(() =>
    (Object.keys(GRUPOS) as Grupo[])
      .map((grupo) => ({ nome: GRUPOS[grupo], perguntas: this.exemplos().filter((exemplo) => exemplo.grupo === grupo).map((exemplo) => exemplo.pergunta) }))
      .filter(({ perguntas }) => perguntas.length > 0),
  );
}
