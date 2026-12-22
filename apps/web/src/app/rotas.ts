import type { Routes } from '@angular/router';
import { Leitura } from './leitura/leitura';

export const rotas: Routes = [
  { path: '', component: Leitura, title: 'Leitura de editais' },
  { path: 'avaliacao', loadComponent: () => import('./avaliacao/avaliacao').then((modulo) => modulo.TelaDaAvaliacao), title: 'Avaliação | Leitura de editais' },
  { path: '**', redirectTo: '' },
];
