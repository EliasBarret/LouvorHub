import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PaletaCoresItem } from '../../../models';
import { nomeDaCor } from '../../nova-escala/nova-escala.dominio';

const COR_HEX = /^#[0-9a-f]{6}$/i;

interface CorDaPaleta {
  hex: string;
  nome: string;
}

interface ItemDaPaleta {
  descricao: string;
  cores: CorDaPaleta[];
}

@Component({
  selector: 'app-paleta-cores-card',
  templateUrl: './paleta-cores-card.component.html',
  styleUrl: './paleta-cores-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaletaCoresCardComponent {
  readonly paleta = input.required<PaletaCoresItem[]>();

  readonly itens = computed<ItemDaPaleta[]>(() =>
    this.paleta().flatMap(item => {
      const cores = item.cores
        .filter(hex => COR_HEX.test(hex))
        .map(hex => ({ hex, nome: nomeDaCor(hex, item.nomes) }));
      return cores.length ? [{ descricao: item.descricao.trim(), cores }] : [];
    }),
  );
}
