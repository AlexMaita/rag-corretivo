import { Component, input, output } from '@angular/core';
import type { Resposta } from '@rag/contratos';
import { DESFECHOS } from '../textos';

/** Resposta em ficha pautada. Cada número leva ao trecho na folha ao lado. */
@Component({
  selector: 'rag-ficha',
  template: `
    @let ficha = resposta();
    <article class="ficha" aria-labelledby="pergunta-feita">
      <h2 id="pergunta-feita">{{ pergunta() }}</h2>
      <p class="desfecho" [class.desvio]="ficha.desfecho !== 'respondida'">{{ nomes[ficha.desfecho] }}</p>
      <div class="pauta">
        @for (frase of ficha.frases; track $index) {
          <p>
            {{ frase.texto }}
            @for (numero of frase.fontes; track numero) {
              <button type="button" class="chamada" [attr.aria-pressed]="numero === aberta()" [attr.aria-label]="'Abrir a fonte ' + numero" (click)="abriu.emit(numero)">{{ numero }}</button>
            }
          </p>
        }
      </div>
      @for (aviso of ficha.avisos; track aviso) {
        <p class="aviso">{{ aviso }}</p>
      }
      @if (ficha.referencias.length > 0) {
        <h3>Fontes</h3>
        <ul class="referencias">
          @for (referencia of ficha.referencias; track referencia.numeros[0]) {
            <li>
              <span class="numeros">{{ referencia.numeros.join(', ') }}</span>
              <span><a [href]="referencia.endereco" target="_blank" rel="noopener noreferrer">{{ referencia.titulo }}</a>, {{ referencia.detalhe }}</span>
            </li>
          }
        </ul>
      }
      @if (ficha.retidas.length > 0) {
        <h3>Retido na conferência</h3>
        <ul class="retidas">
          @for (retida of ficha.retidas; track $index) {
            <li><s>{{ retida.texto }}</s> {{ retida.motivo }}</li>
          }
        </ul>
      }
    </article>
  `,
})
export class Ficha {
  readonly pergunta = input.required<string>();
  readonly resposta = input.required<Resposta>();
  readonly aberta = input<number>();
  readonly abriu = output<number>();
  protected readonly nomes = DESFECHOS;
}
