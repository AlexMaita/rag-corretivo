import { Component, computed, input } from '@angular/core';
import type { FonteWeb } from '@rag/contratos';
import { escreverData } from '../textos';

/** Trecho que veio da web, como recorte colado na mesa. Não é página de edital e não pode parecer uma. */
@Component({
  selector: 'rag-recorte',
  template: `
    <article class="recorte" aria-labelledby="titulo-do-recorte">
      <p class="origem">Recorte da web, fonte {{ fonte().numero }}</p>
      <h2 id="titulo-do-recorte"><a [href]="fonte().endereco" target="_blank" rel="noopener noreferrer">{{ fonte().titulo }}</a></h2>
      <blockquote>{{ texto() }}</blockquote>
      <p class="prazo">Coletado em {{ coleta() }}. Vale até {{ validade() }}: depois disso a busca ignora este texto e coleta de novo.</p>
    </article>
  `,
})
export class Recorte {
  readonly fonte = input.required<FonteWeb>();
  /** A Wikipédia escreve título de seção como "== História ==". Aqui ele vira uma linha própria. */
  protected readonly texto = computed(() => this.fonte().texto.replace(/ ?={2,} (.+?) ={2,} ?/g, '\n$1\n').trim());
  protected readonly coleta = computed(() => escreverData(this.fonte().coletadoEm));
  protected readonly validade = computed(() => escreverData(this.fonte().validoAte));
}
