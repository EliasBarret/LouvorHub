import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

/** Capa da música: imagem do catálogo ou, sem ela, as iniciais sobre uma cor derivada do título. */
@Component({
  selector: 'app-capa-musica',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '"capa " + tamanho()', '[style.--matiz]': 'matiz()', 'aria-hidden': 'true' },
  template: `
    @if (url() && url() !== falhou()) {
      <img [src]="url()" alt="" loading="lazy" referrerpolicy="no-referrer" (error)="falhou.set(url() ?? null)" />
    } @else if (medley()) {
      <span class="material-icons-outlined">merge_type</span>
    } @else {
      <span class="iniciais">{{ iniciais() }}</span>
    }
  `,
  styles: `
    :host {
      flex: none;
      width: 44px;
      height: 44px;
      display: grid;
      place-items: center;
      overflow: hidden;
      border-radius: 12px;
      background: hsl(var(--matiz) 45% 88%);
      color: hsl(var(--matiz) 45% 28%);
      font-weight: 700;
      font-size: 14px;
    }
    :host-context([data-theme='dark']) {
      background: hsl(var(--matiz) 30% 26%);
      color: hsl(var(--matiz) 60% 84%);
    }
    :host(.p) { width: 36px; height: 36px; border-radius: 10px; font-size: 12px; }
    :host(.g) { width: 72px; height: 72px; border-radius: 18px; font-size: 22px; }
    :host(.c) { width: 100%; height: auto; aspect-ratio: 1; border-radius: 12px; font-size: 26px; }
    img { width: 100%; height: 100%; object-fit: cover; }
    .material-icons-outlined { font-size: 22px; }
  `,
})
export class CapaMusicaComponent {
  readonly titulo = input('');
  readonly url = input<string | null | undefined>(null);
  readonly medley = input(false);
  /** p (36px), m (44px), g (72px) ou c (largura do cartão). */
  readonly tamanho = input<'p' | 'm' | 'g' | 'c'>('m');

  /** URL que não carregou (cai nas iniciais até a URL mudar). */
  protected readonly falhou = signal<string | null>(null);

  protected readonly iniciais = computed(() => {
    const palavras = this.titulo()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((p) => p.length > 2 || /\p{N}/u.test(p));
    const base = palavras.length ? palavras : this.titulo().split(/\s+/).filter(Boolean);
    return base
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase();
  });

  protected readonly matiz = computed(() => {
    let soma = 0;
    for (const letra of this.titulo()) soma = (soma * 31 + letra.charCodeAt(0)) % 360;
    return soma;
  });
}
