import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { corDoAvatar } from './equipe-apoio';

/** Foto ou iniciais da pessoa, com cor estável por usuário. O estilo `ne-avatar` vem de nova-escala.estilo.scss. */
@Component({
  selector: 'app-ne-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [':host { display: contents; }'],
  template: `
    <span
      class="ne-avatar"
      aria-hidden="true"
      [style.--c]="cor()"
      [style.width.px]="tamanho()"
      [style.height.px]="tamanho()"
      [style.font-size.px]="fonte()"
      [style.opacity]="esmaecido() ? 0.55 : null"
    >
      @if (foto(); as src) {
        <img [src]="src" alt="" loading="lazy" />
      } @else {
        {{ iniciais() }}
      }
    </span>
  `,
})
export class AvatarMembroComponent {
  readonly usuarioId = input.required<number>();
  readonly iniciais = input('');
  readonly foto = input<string | null>(null);
  readonly tamanho = input(36);
  readonly esmaecido = input(false);

  protected readonly cor = computed(() => corDoAvatar(this.usuarioId()));
  protected readonly fonte = computed(() => Math.round(this.tamanho() * 0.36));
}
