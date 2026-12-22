import { httpResource } from '@angular/common/http';
import { Component, computed, signal } from '@angular/core';
import type { Avaliacao, CasoAvaliado, Grupo } from '@rag/contratos';
import { DESFECHOS, ETAPAS, escreverData, GRUPOS } from '../textos';

interface Linha {
  nome: string;
  casos: CasoAvaliado[];
  acertos: number;
  citacoes: number | null;
}

/** Resultado da prova, pergunta por pergunta, como uma prova corrigida. */
@Component({
  selector: 'rag-avaliacao',
  template: `
    <div class="prova">
      <h1>Prova corrigida</h1>
      @if (avaliacao.error()) {
        <p class="aviso">Ainda não há resultado gravado. Rode <code>npm run avaliar -- prova --gravar</code> com o Ollama ligado.</p>
      } @else if (avaliacao.hasValue()) {
        <p>
          {{ avaliacao.value().casos.length }} perguntas que não foram usadas nos ajustes, respondidas por {{ avaliacao.value().modelo }} em {{ data() }}, uma vez só. A correção é feita em código: compara o desfecho,
          os valores esperados e a página citada.
        </p>
        <table>
          <caption class="so-leitor">Acertos por grupo de pergunta</caption>
          <thead>
            <tr><th scope="col">Grupo</th><th scope="col">Acertos</th><th scope="col">Citação certa</th><th scope="col">Pergunta por pergunta</th></tr>
          </thead>
          <tbody>
            @for (linha of placar(); track linha.nome) {
              <tr>
                <th scope="row">{{ linha.nome }}</th>
                <td>{{ linha.acertos }} de {{ linha.casos.length }}</td>
                <td>{{ linha.citacoes === null ? 'não se aplica' : linha.citacoes + ' de ' + linha.casos.length }}</td>
                <td>
                  <span class="vistos">
                    @for (caso of linha.casos; track caso.id) {
                      <a [href]="'/avaliacao#' + caso.id" (click)="irPara($event, caso.id)" [class.errado]="!caso.acertou" [attr.aria-label]="caso.id + (caso.acertou ? ', certa' : ', errada')">{{ caso.acertou ? '✓' : '✗' }}</a>
                    }
                  </span>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <fieldset class="filtro">
          <legend>Mostrar</legend>
          <label><input type="radio" name="filtro" [checked]="!soErros()" (change)="soErros.set(false)" /> todas as perguntas</label>
          <label><input type="radio" name="filtro" [checked]="soErros()" (change)="soErros.set(true)" /> só os erros ({{ erros() }})</label>
        </fieldset>
        <ol class="questoes">
          @for (caso of visiveis(); track caso.id) {
            <li [id]="caso.id" [class.errada]="!caso.acertou" tabindex="-1">
              <p class="correcao"><span aria-hidden="true">{{ caso.acertou ? '✓' : '✗' }}</span> {{ caso.acertou ? 'certa' : 'errada' }}</p>
              <h2>{{ caso.pergunta }}</h2>
              <dl>
                <dt>Esperado</dt><dd>{{ caso.esperado }}</dd>
                <dt>{{ desfechos[caso.resposta.desfecho] }}</dt><dd>{{ juntar(caso) }}</dd>
                @if (caso.observacao) {<dt>Correção</dt><dd class="nota">{{ caso.observacao }}</dd>}
                @if (caso.resposta.referencias.length > 0) {
                  <dt>Citou</dt><dd>@for (referencia of caso.resposta.referencias; track $index) {<span class="citou">{{ referencia.titulo }}, {{ referencia.detalhe }}</span>}</dd>
                }
                <dt>Percurso</dt><dd>{{ percurso(caso) }}</dd>
              </dl>
            </li>
          }
        </ol>
      } @else {
        <p>Abrindo o resultado...</p>
      }
    </div>
  `,
})
export class TelaDaAvaliacao {
  protected readonly avaliacao = httpResource<Avaliacao>(() => '/api/avaliacao');
  protected readonly soErros = signal(false);
  protected readonly desfechos = DESFECHOS;

  readonly #casos = computed(() => (this.avaliacao.hasValue() ? this.avaliacao.value().casos : []));
  protected readonly data = computed(() => (this.avaliacao.hasValue() ? escreverData(this.avaliacao.value().rodadaEm) : ''));
  protected readonly erros = computed(() => this.#casos().filter((caso) => !caso.acertou).length);
  protected readonly visiveis = computed(() => (this.soErros() ? this.#casos().filter((caso) => !caso.acertou) : this.#casos()));
  protected readonly placar = computed<Linha[]>(() =>
    (Object.keys(GRUPOS) as Grupo[]).map((grupo) => {
      const casos = this.#casos().filter((caso) => caso.grupo === grupo);
      const pedemCitacao = casos.some((caso) => caso.citacaoCerta !== null);
      return { nome: GRUPOS[grupo], casos, acertos: casos.filter((caso) => caso.acertou).length, citacoes: pedemCitacao ? casos.filter((caso) => caso.citacaoCerta).length : null };
    }),
  );

  protected juntar(caso: CasoAvaliado): string {
    return caso.resposta.frases.map((frase) => frase.texto).join(' ');
  }

  protected percurso(caso: CasoAvaliado): string {
    return caso.caminho.map((etapa) => ETAPAS[etapa as keyof typeof ETAPAS]).join(', ');
  }

  protected irPara(evento: Event, id: string): void {
    evento.preventDefault();
    this.soErros.update((soErros) => soErros && !this.#casos().find((caso) => caso.id === id)?.acertou);
    // Espera a lista voltar a mostrar a pergunta quando o filtro a escondia.
    requestAnimationFrame(() => {
      const questao = document.getElementById(id);
      questao?.scrollIntoView();
      questao?.focus({ preventScroll: true });
    });
  }
}
