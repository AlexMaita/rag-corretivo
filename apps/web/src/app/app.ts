import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'rag-app',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <header class="topo">
      <p class="nome">Leitura de editais</p>
      <nav aria-label="Telas">
        <a routerLink="/" routerLinkActive="atual" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: true }">Perguntar</a>
        <a routerLink="/avaliacao" routerLinkActive="atual" ariaCurrentWhenActive="page">Avaliação</a>
      </nav>
      <p class="aviso-fixo">Informa o que está nos editais. Não é parecer jurídico nem conselho de participação.</p>
    </header>
    <main><router-outlet /></main>
  `,
})
export class App {}
