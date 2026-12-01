import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ESTRATEGIAS_EQUIPE, ESTRATEGIAS_MUSICAS } from '../geracao/estrategias';
import { plural } from '../nova-escala.dominio';
import { configDaSugestao } from '../nova-escala.geracao';
import { NovaEscalaStore } from '../nova-escala.store';
import { FolhaComponent } from './folha.component';

/** Folha "Critérios usados": o que o gerador considerou e os avisos que ele deixou. */
@Component({
  selector: 'app-ne-criterios-folha',
  imports: [FolhaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './criterios-folha.component.html',
  styleUrl: './criterios-folha.component.scss',
})
export class CriteriosFolhaComponent {
  protected readonly store = inject(NovaEscalaStore);
  protected readonly plural = plural;

  protected readonly config = computed(() => {
    const sugestao = this.store.sugestao();
    return sugestao ? configDaSugestao(sugestao) : null;
  });
  protected readonly rotuloEquipe = computed(
    () => ESTRATEGIAS_EQUIPE.find((e) => e.valor === this.config()?.estrategiaEquipe)?.rotulo ?? '',
  );
  protected readonly rotuloMusicas = computed(
    () => ESTRATEGIAS_MUSICAS.find((e) => e.valor === this.config()?.estrategiaMusicas)?.rotulo ?? '',
  );
  protected readonly vagas = computed(() =>
    Object.entries(this.config()?.vagas ?? {})
      .filter(([, total]) => total > 0)
      .map(([funcao, total]) => `${total} ${funcao}`)
      .join(' · '),
  );
  protected readonly momentos = computed(() =>
    Object.entries(this.config()?.momentos ?? {})
      .filter(([, total]) => total > 0)
      .map(([momento, total]) => `${total} em ${momento}`)
      .join(' · '),
  );

  protected ajustar(): void {
    this.store.abrirFolha({ tipo: 'gerar' });
  }
}
