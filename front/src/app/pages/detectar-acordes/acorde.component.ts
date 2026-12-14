import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { partesDoAcorde, SEM_ACORDE } from '../../utils/acordes-teoria';

/** Acorde com a extensão sobrescrita e o baixo mais leve: Bm⁷, D/F#. "N" vira um traço. */
@Component({
  selector: 'app-acorde',
  template: `
    @if (semAcorde()) {
      <span class="sem" title="Sem acorde">–</span>
    } @else {
      @if (partes(); as p) {
        {{ p.raiz }}{{ p.menor ? 'm' : '' }}@if (p.extensao) {<sup>{{ p.extensao }}</sup>}@if (p.baixo) {<span class="baixo">/{{ p.baixo }}</span>}
      } @else {
        {{ acorde() }}
      }
    }
  `,
  styles: `
    :host { white-space: nowrap; }
    sup { font-size: 0.62em; font-weight: 700; margin-left: 1px; }
    .baixo { font-weight: 600; opacity: 0.75; }
    .sem { opacity: 0.5; font-weight: 500; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AcordeComponent {
  readonly acorde = input.required<string>();
  protected readonly semAcorde = computed(() => this.acorde() === SEM_ACORDE);
  protected readonly partes = computed(() => partesDoAcorde(this.acorde()));
}
