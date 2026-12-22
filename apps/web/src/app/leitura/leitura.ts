import { httpResource } from '@angular/common/http';
import { Component, computed, ElementRef, inject, viewChild } from '@angular/core';
import type { Edital } from '@rag/contratos';
import { escreverData } from '../textos';
import { Consulta } from './consulta';
import { type Exemplo, Exemplos } from './exemplos';
import { Ficha } from './ficha';
import { Folha } from './folha';
import { Indice } from './indice';
import { Perguntar } from './perguntar';
import { Recorte } from './recorte';
import { Regua } from './regua';

interface Saude {
  modo: 'demonstracao' | 'ao-vivo';
  modelo: string;
  gravadoEm: string | null;
}

@Component({
  selector: 'rag-leitura',
  imports: [Exemplos, Ficha, Folha, Indice, Perguntar, Recorte, Regua],
  template: `
    <h1 class="so-leitor">Perguntas sobre os editais</h1>
    <div class="mesa">
      <rag-perguntar [ocupada]="consulta.ocupada()" [ajuda]="ajuda()" (perguntou)="consulta.perguntar($event)" />
      <rag-regua [eventos]="consulta.eventos()" [ocupada]="consulta.ocupada()" [editais]="editais.value()" />
      <div class="anotacoes">
        @if (consulta.problema(); as problema) {
          <div class="problema" role="alert">
            <h2>{{ problema.title }}</h2>
            <p>{{ problema.detail }}</p>
          </div>
        }
        @if (consulta.resposta(); as resposta) {
          <rag-ficha [pergunta]="consulta.pergunta()" [resposta]="resposta" [aberta]="consulta.fonte()?.numero" (abriu)="abrir($event)" />
        }
      </div>
      <div class="documento" #documento>
        @let fonte = consulta.fonte();
        @if (fonte?.tipo === 'edital') {
          <rag-folha [fonte]="fonte" [fontes]="consulta.resposta()?.fontes ?? []" [editais]="editais.value()" (abriu)="consulta.abrirFonte($event)" />
        } @else if (fonte?.tipo === 'web') {
          <rag-recorte [fonte]="fonte" />
        } @else {
          <rag-indice [editais]="editais.value()" />
        }
      </div>
      <rag-exemplos [exemplos]="exemplos.value()" [atual]="consulta.pergunta()" [ocupada]="consulta.ocupada()" (escolheu)="consulta.perguntar($event)" />
    </div>
  `,
})
export class Leitura {
  protected readonly consulta = inject(Consulta);
  protected readonly editais = httpResource<Edital[]>(() => '/api/editais', { defaultValue: [] });
  protected readonly exemplos = httpResource<Exemplo[]>(() => '/api/exemplos', { defaultValue: [] });
  readonly #saude = httpResource<Saude>(() => '/api/saude');
  private readonly documento = viewChild.required<ElementRef<HTMLElement>>('documento');

  protected readonly ajuda = computed(() => {
    if (this.#saude.error()) return 'A API não respondeu. Confira o terminal com npm run tela.';
    if (!this.#saude.hasValue()) return '';
    const { modo, modelo, gravadoEm } = this.#saude.value();
    if (modo === 'ao-vivo') return `Respostas de ${modelo}, na hora.`;
    return `Demonstração com respostas de ${modelo} gravadas em ${escreverData(gravadoEm ?? '')}. Só as perguntas prontas têm resposta.`;
  });

  /** Em tela estreita a folha fica embaixo da ficha, então a tela desce até ela. */
  protected abrir(numero: number): void {
    this.consulta.abrirFonte(numero);
    if (matchMedia('(max-width: 899px)').matches) this.documento().nativeElement.scrollIntoView();
  }
}
