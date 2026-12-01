import { Component, HostListener, ViewEncapsulation, input, output } from '@angular/core';

/**
 * Painel que sobe da base no celular e vira janela no desktop.
 * Conteúdo vai no corpo; botões de ação em `<div rodape>`. Estilo em nova-escala.estilo.scss.
 */
@Component({
  selector: 'app-ne-folha',
  encapsulation: ViewEncapsulation.None,
  template: `
    <div class="ne-folha-fundo" (click)="fechar.emit()">
      <section
        class="ne-folha"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="titulo()"
        (click)="$event.stopPropagation()"
      >
        <header class="ne-folha-topo">
          <h2>{{ titulo() }}</h2>
          <button type="button" class="ne-icone-btn" aria-label="Fechar" (click)="fechar.emit()">
            <span class="material-icons-outlined" aria-hidden="true">close</span>
          </button>
        </header>
        <div class="ne-folha-corpo"><ng-content /></div>
        <div class="ne-folha-rodape"><ng-content select="[rodape]" /></div>
      </section>
    </div>
  `,
})
export class FolhaComponent {
  readonly titulo = input.required<string>();
  readonly fechar = output<void>();

  @HostListener('document:keydown.escape')
  aoApertarEsc(): void {
    this.fechar.emit();
  }
}
