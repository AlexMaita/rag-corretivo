import { Component, input } from '@angular/core';
import type { Edital } from '@rag/contratos';
import { escreverData } from '../textos';

/** Lista dos editais guardados, mostrada enquanto não há citação aberta. */
@Component({
  selector: 'rag-indice',
  template: `
    <section class="indice" aria-labelledby="titulo-do-indice">
      <h2 id="titulo-do-indice">Editais guardados</h2>
      <p>Pregões eletrônicos do Paraná, baixados do Portal Nacional de Contratações Públicas.</p>
      <ul>
        @for (edital of editais(); track edital.id) {
          <li>
            <a [href]="edital.endereco" target="_blank" rel="noopener noreferrer">{{ edital.municipio }}, pregão {{ edital.pregao }}</a>
            <span>{{ edital.assunto }}</span>
            <span>{{ edital.paginas }} páginas, publicado em {{ data(edital.publicadoEm) }}</span>
          </li>
        }
      </ul>
    </section>
  `,
})
export class Indice {
  readonly editais = input.required<Edital[]>();
  protected readonly data = escreverData;
}
