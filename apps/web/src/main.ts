import { provideHttpClient, withFetch } from '@angular/common/http';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { App } from './app/app';
import { rotas } from './app/rotas';

bootstrapApplication(App, { providers: [provideHttpClient(withFetch()), provideRouter(rotas)] }).catch((erro) => console.error(erro));
