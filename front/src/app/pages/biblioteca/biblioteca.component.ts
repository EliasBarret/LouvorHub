import { Component, ViewEncapsulation } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/**
 * Casca das telas de músicas (lista, adicionar, cadastro, medley, importar, curadoria).
 * Usa ViewEncapsulation.None para que as classes `ne-*` da nova escala e as `bm-*` da biblioteca
 * valham em todas as páginas filhas, no mesmo padrão visual do assistente de escala.
 */
@Component({
  selector: 'app-biblioteca',
  imports: [RouterOutlet],
  encapsulation: ViewEncapsulation.None,
  template: '<router-outlet />',
  styleUrls: ['../nova-escala/nova-escala.estilo.scss', './biblioteca.estilo.scss'],
})
export class BibliotecaComponent {}
