import { Component, input, output, signal } from '@angular/core';

const MINIMO = 8;

@Component({
  selector: 'rag-perguntar',
  template: `
    <form class="perguntar" (submit)="enviar($event)">
      <label for="pergunta">Pergunta sobre os editais</label>
      <div class="campo">
        <textarea id="pergunta" rows="2" maxlength="400" [value]="texto()" (input)="texto.set($any($event.target).value)" (keydown.enter)="enviar($event)" aria-describedby="ajuda-da-pergunta"></textarea>
        <button type="submit" [disabled]="ocupada()">{{ ocupada() ? 'Lendo...' : 'Perguntar' }}</button>
      </div>
      <p id="ajuda-da-pergunta" class="ajuda" [class.erro]="curta()">{{ curta() ? 'Escreva uma pergunta com pelo menos 8 letras.' : ajuda() }}</p>
    </form>
  `,
})
export class Perguntar {
  readonly ocupada = input(false);
  readonly ajuda = input('');
  readonly perguntou = output<string>();

  protected readonly texto = signal('');
  protected readonly curta = signal(false);

  protected enviar(evento: Event): void {
    // Shift+Enter quebra a linha.
    if (evento instanceof KeyboardEvent && evento.shiftKey) return;
    evento.preventDefault();
    const pergunta = this.texto().trim();
    this.curta.set(pergunta.length < MINIMO);
    if (!this.curta() && !this.ocupada()) this.perguntou.emit(pergunta);
  }
}
