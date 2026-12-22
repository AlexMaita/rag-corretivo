import { httpResource } from '@angular/common/http';
import { afterRenderEffect, Component, computed, ElementRef, inject, input, linkedSignal, output } from '@angular/core';
import type { Edital, Fonte, FonteEdital } from '@rag/contratos';
import { escreverData } from '../textos';
import { marcarPagina } from './marcas';

/** Página do edital, com os trechos citados marcados no lugar. */
@Component({
  selector: 'rag-folha',
  template: `
    <article class="folha" aria-labelledby="titulo-da-folha">
      <header>
        <h2 id="titulo-da-folha">{{ fonte().titulo }}</h2>
        <p>Publicado em {{ data() }}. <a [href]="fonte().endereco" target="_blank" rel="noopener noreferrer">Ver no PNCP</a></p>
      </header>
      <nav class="virar" aria-label="Páginas do edital">
        <button type="button" [disabled]="numero() <= 1" (click)="numero.set(numero() - 1)">Anterior</button>
        <span aria-live="polite">Página {{ numero() }}{{ total() ? ' de ' + total() : '' }}</span>
        <button type="button" [disabled]="numero() >= total()" (click)="numero.set(numero() + 1)">Seguinte</button>
      </nav>
      <div class="texto" tabindex="0" role="region" aria-label="Texto da página">
        @if (pagina.error()) {
          <p class="aviso">A página não abriu. <button type="button" (click)="pagina.reload()">Tentar de novo</button></p>
        } @else {
          @for (paragrafo of paragrafos(); track $index) {
            <p>
              @for (pedaco of paragrafo; track $index) {
                @if (pedaco.numero === null) {<span>{{ pedaco.texto }}</span>} @else {<mark [class.aberta]="pedaco.numero === fonte().numero" [attr.data-numero]="pedaco.numero">@if (pedaco.comeco) {<button type="button" class="na-margem" [attr.aria-label]="'Fonte ' + pedaco.numero" (click)="abriu.emit(pedaco.numero)">{{ pedaco.numero }}</button>}{{ pedaco.texto }}</mark>}
              }
            </p>
          } @empty {
            <p class="esperando">Abrindo a página...</p>
          }
        }
      </div>
    </article>
  `,
})
export class Folha {
  readonly fonte = input.required<FonteEdital>();
  /** Todas as fontes da resposta: as da mesma página também aparecem marcadas. */
  readonly fontes = input.required<Fonte[]>();
  readonly editais = input<Edital[]>([]);
  readonly abriu = output<number>();
  readonly #elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Segue a citação aberta, e muda quando a pessoa vira a página. */
  protected readonly numero = linkedSignal(() => this.fonte().pagina);
  protected readonly total = computed(() => this.editais().find(({ id }) => id === this.fonte().edital)?.paginas ?? 0);
  protected readonly data = computed(() => escreverData(this.fonte().publicadoEm));
  protected readonly pagina = httpResource<{ texto: string }>(() => `/api/editais/${this.fonte().edital}/paginas/${this.numero()}`);
  protected readonly paragrafos = computed(() => {
    if (!this.pagina.hasValue()) return [];
    const daPagina = this.fontes().filter((fonte): fonte is FonteEdital => fonte.tipo === 'edital' && fonte.edital === this.fonte().edital && fonte.pagina === this.numero());
    return marcarPagina(this.pagina.value().texto, daPagina);
  });

  constructor() {
    // Rola só a folha, nunca a tela, até a marca aberta ficar no terço de cima.
    afterRenderEffect(() => {
      this.paragrafos();
      const caixa = this.#elemento.nativeElement.querySelector<HTMLElement>('.texto');
      const marca = caixa?.querySelector<HTMLElement>(`mark[data-numero="${this.fonte().numero}"]`);
      if (caixa) caixa.scrollTop = marca ? marca.offsetTop - caixa.clientHeight / 3 : 0;
    });
  }
}
