import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { VOCAL } from '../../../utils/funcoes';
import { conducaoDaMusica, equipeDaMusica, ordenarEquipe } from '../nova-escala.dominio';
import { NovaEscalaStore } from '../nova-escala.store';
import { PessoaEscalada, pessoaEscalada } from './equipe-apoio';

/**
 * Quem conduz uma música. Os cantores da música aparecem direto; "Outro" mostra quem toca
 * (um ministro no violão, por exemplo). Só conduz quem está escalado na música.
 */
@Component({
  selector: 'app-ne-conducao-musica',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="conducao" role="group" [attr.aria-label]="'Quem conduz ' + titulo()">
      <span class="conducao-rotulo" aria-hidden="true">
        <span class="material-icons-outlined xs">mic</span>
        Condução
      </span>
      @if (opcoes().length === 0) {
        <span class="conducao-dica">Escale a equipe para definir quem conduz.</span>
      } @else {
        <div class="conducao-chips">
          @for (pessoa of visiveis(); track pessoa.usuarioId) {
            <button
              type="button"
              class="conducao-chip"
              [class.on]="pessoa.usuarioId === conducao()"
              [attr.aria-pressed]="pessoa.usuarioId === conducao()"
              [attr.aria-label]="rotulo(pessoa)"
              (click)="escolher(pessoa.usuarioId)"
            >
              @if (pessoa.usuarioId === conducao()) {
                <span class="material-icons-outlined xs" aria-hidden="true">mic</span>
              }
              <span class="conducao-nome">{{ pessoa.primeiroNome }}</span>
              @if (pessoa.funcao !== vocal) {
                <small>{{ pessoa.funcao }}</small>
              }
              @if (pessoa.usuarioId === conducao()) {
                <small class="conducao-selo">conduz</small>
              }
            </button>
          }
          @if (outros().length > 0 && !mostrarOutros()) {
            <button type="button" class="conducao-outro" (click)="verOutros.set(true)">
              <span class="material-icons-outlined xs" aria-hidden="true">add</span>
              Definir outro
            </button>
          }
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .conducao { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; min-width: 0; }
    .conducao-rotulo {
      display: inline-flex; align-items: center; gap: 3px; font-size: 12px; font-weight: 600;
      color: var(--text-secondary); white-space: nowrap;
    }
    .conducao-dica { font-size: 12px; color: var(--text-muted); }
    .conducao-chips { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
    .conducao-chip, .conducao-outro {
      min-height: 32px; max-width: 100%; display: inline-flex; align-items: center; gap: 4px; padding: 4px 11px;
      border-radius: 999px; font-size: 12.5px; font-weight: 600; line-height: 1.2;
    }
    .conducao-chip {
      border: 1px solid var(--border-color); background: var(--bg-white); color: var(--text-primary);
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .conducao-chip small { display: inline; font-size: 11.5px; font-weight: 500; color: var(--text-muted); }
    .conducao-chip.on {
      background: var(--status-danger-bg); border-color: var(--status-danger); color: var(--status-danger);
    }
    .conducao-chip.on small { color: var(--status-danger); }
    .conducao-selo { font-weight: 700 !important; }
    .conducao-nome { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .conducao-outro { color: var(--accent-gold); font-weight: 700; padding-inline: 6px; }
    .conducao-chip:focus-visible, .conducao-outro:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
  `,
})
export class ConducaoMusicaComponent {
  private readonly store = inject(NovaEscalaStore);

  readonly musicaId = input.required<number>();
  readonly titulo = input('a música');

  protected readonly vocal = VOCAL;
  protected readonly verOutros = signal(false);

  private readonly musica = computed(() =>
    this.store.rascunho().musicas.find((m) => m.musicaId === this.musicaId()),
  );

  protected readonly conducao = computed(() => {
    const musica = this.musica();
    return musica ? conducaoDaMusica(this.store.rascunho(), musica) : null;
  });

  /** Equipe da música, cantores primeiro. Quem está em duas funções aparece uma vez só. */
  protected readonly opcoes = computed<PessoaEscalada[]>(() => {
    const membros = this.store.membrosPorId();
    const vistos = new Set<number>();
    return ordenarEquipe(equipeDaMusica(this.store.rascunho(), this.musicaId()))
      .filter((escalado) => !vistos.has(escalado.usuarioId) && vistos.add(escalado.usuarioId))
      .map((escalado) => pessoaEscalada(escalado, membros));
  });

  protected readonly outros = computed(() => this.opcoes().filter((p) => p.funcao !== VOCAL));

  /** Sem cantores, todos já aparecem; com um músico conduzindo, a lista fica aberta. */
  protected readonly mostrarOutros = computed(
    () =>
      this.verOutros() ||
      this.opcoes().every((p) => p.funcao !== VOCAL) ||
      this.outros().some((p) => p.usuarioId === this.conducao()),
  );

  protected readonly visiveis = computed(() =>
    this.mostrarOutros() ? this.opcoes() : this.opcoes().filter((p) => p.funcao === VOCAL),
  );

  protected rotulo(pessoa: PessoaEscalada): string {
    const funcao = pessoa.funcao === VOCAL ? '' : `, ${pessoa.funcao}`;
    return pessoa.usuarioId === this.conducao()
      ? `${pessoa.nome}${funcao} conduz. Toque para tirar.`
      : `${pessoa.nome}${funcao}: definir na condução`;
  }

  protected escolher(usuarioId: number): void {
    this.store.definirConducao(this.musicaId(), usuarioId);
  }
}
