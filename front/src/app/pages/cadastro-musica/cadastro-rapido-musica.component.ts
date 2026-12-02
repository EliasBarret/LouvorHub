import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Musica } from '../../models';
import { MusicaService } from '../../services/musica.service';
import { mensagemDeErro } from '../biblioteca/biblioteca.util';

@Component({
  selector: 'app-cadastro-rapido-musica',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialogo aria-labelledby="cadastro-rapido-titulo"
      (keydown.escape)="$event.stopPropagation()" (cancel)="$event.preventDefault(); cancelar()">
      <form (submit)="$event.preventDefault(); salvar(titulo.value, artista.value)">
        <h2 id="cadastro-rapido-titulo">Cadastrar música</h2>
        <p>A música será salva na biblioteca e adicionada a esta escala.</p>
        <label>Título
          <input #titulo required maxlength="200" [value]="tituloInicial().trim().slice(0, 200)" [disabled]="salvando()" autofocus />
        </label>
        <label>Artista ou ministério
          <input #artista required [disabled]="salvando()" />
        </label>
        @if (erro()) { <p role="alert">{{ erro() }}</p> }
        <div class="acoes">
          <button type="button" (click)="cancelar()" [disabled]="salvando()">Cancelar</button>
          <button type="submit" [disabled]="salvando()">{{ salvando() ? 'Salvando…' : 'Salvar e adicionar' }}</button>
        </div>
      </form>
    </dialog>
  `,
  styles: `
    dialog { margin: auto; width: min(400px, calc(100% - 32px)); padding: 20px; border: 1px solid var(--border-color);
      border-radius: var(--radius-lg); color: var(--text-primary); background: var(--bg-white); }
    dialog::backdrop { background: rgb(0 0 0 / 45%); }
    form, label { display: grid; gap: 8px; }
    form { gap: 16px; }
    h2 { font-size: 18px; }
    p { color: var(--text-secondary); }
    [role=alert] { color: var(--status-danger); }
    input, button { min-height: 44px; padding: 8px 12px; border: 1px solid var(--border-color); border-radius: var(--radius-sm);
      background: var(--bg-white); color: var(--text-primary); }
    .acoes { display: flex; justify-content: flex-end; gap: 8px; }
    [type=submit] { background: var(--primary); color: var(--primary-on); }
    button:disabled { opacity: 0.6; }
  `,
})
export class CadastroRapidoMusicaComponent {
  readonly tituloInicial = input.required<string>();
  readonly cadastrada = output<Musica>();
  readonly cancelado = output<void>();

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly musicas = inject(MusicaService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly salvando = signal(false);
  protected readonly erro = signal('');

  constructor() {
    afterNextRender(() => this.dialogo().nativeElement.showModal());
  }

  protected cancelar(): void {
    if (this.salvando()) return;
    this.dialogo().nativeElement.close();
    this.cancelado.emit();
  }

  protected salvar(titulo: string, artista: string): void {
    if (this.salvando()) return;
    if (!titulo.trim() || !artista.trim()) {
      this.erro.set('Informe o título e o artista ou ministério.');
      return;
    }
    this.erro.set('');
    this.salvando.set(true);
    this.musicas.createMusica({ titulo: titulo.trim(), artista: artista.trim(), observacoes: '' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ data }) => {
          this.dialogo().nativeElement.close();
          this.cadastrada.emit(data);
        },
        error: (erro: unknown) => {
          this.erro.set(mensagemDeErro(erro, 'Não foi possível cadastrar a música. Tente novamente.'));
          this.salvando.set(false);
        },
      });
  }
}
