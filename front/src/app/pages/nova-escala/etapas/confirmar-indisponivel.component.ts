import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

let proximoId = 0;

/** Confirmação ao escalar alguém indisponível na data. Não bloqueia: quem escala decide. */
@Component({
  selector: 'app-ne-confirmar-indisponivel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: ['.ne-folha-fundo { align-items: center; } .ne-dialogo { outline: none; }'],
  template: `
    <div class="ne-folha-fundo" (click)="cancelar.emit()">
      <div
        class="ne-dialogo"
        role="alertdialog"
        aria-modal="true"
        tabindex="-1"
        [attr.aria-labelledby]="id + '-titulo'"
        [attr.aria-describedby]="id + '-texto'"
        (click)="$event.stopPropagation()"
        (keydown)="aoTeclar($event)"
      >
        <h2 [id]="id + '-titulo'">Pessoa indisponível</h2>
        <p [id]="id + '-texto'">{{ nome() }} está indisponível nesta data ({{ detalhe() }}). Escalar mesmo assim?</p>
        <div class="ne-dialogo-acoes">
          <button #cancelarBtn type="button" class="ne-btn pri" (click)="cancelar.emit()">Cancelar</button>
          <button type="button" class="ne-btn sec" (click)="confirmar.emit()">Escalar mesmo assim</button>
        </div>
      </div>
    </div>
  `,
})
export class ConfirmarIndisponivelComponent {
  readonly nome = input.required<string>();
  readonly detalhe = input.required<string>();
  readonly confirmar = output<void>();
  readonly cancelar = output<void>();

  protected readonly id = `ne-confirmar-${++proximoId}`;
  private readonly documento = inject(DOCUMENT);
  private readonly botaoCancelar = viewChild.required<ElementRef<HTMLButtonElement>>('cancelarBtn');

  constructor() {
    const anterior = this.documento.activeElement;
    afterNextRender(() => this.botaoCancelar().nativeElement.focus());
    inject(DestroyRef).onDestroy(() => {
      if (anterior instanceof HTMLElement) anterior.focus();
    });
  }

  /** ESC fecha só a confirmação (não a folha por baixo) e o Tab fica preso nos dois botões. */
  protected aoTeclar(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      evento.stopPropagation();
      this.cancelar.emit();
      return;
    }
    if (evento.key !== 'Tab') return;
    const botoes = Array.from((evento.currentTarget as HTMLElement).querySelectorAll('button'));
    const primeiro = botoes[0];
    const ultimo = botoes[botoes.length - 1];
    const ativo = this.documento.activeElement;
    if (evento.shiftKey && (ativo === primeiro || ativo === evento.currentTarget)) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && ativo === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }
}
