import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { NovaEscalaStore } from '../nova-escala.store';
import { FolhaComponent } from './folha.component';

/** Folha "Como começar": do zero, copiando uma escala anterior ou gerando automaticamente (uma data ou o mês). */
@Component({
  selector: 'app-ne-comecar-folha',
  imports: [FolhaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './comecar-folha.component.html',
  styleUrl: './comecar-folha.component.scss',
})
export class ComecarFolhaComponent {
  protected readonly store = inject(NovaEscalaStore);
  private readonly router = inject(Router);

  protected readonly temAnteriores = computed(() => this.store.anteriores().length > 0);

  protected readonly dicaDeCopiar = computed(() => {
    if (this.temAnteriores()) return 'Reaproveita equipe, paleta, horários e, se quiser, as músicas';
    return this.store.rascunho().igrejaId
      ? 'Ainda não há escalas anteriores desta igreja'
      : 'Escolha a igreja para ver as escalas anteriores';
  });

  /** O mês tem tela própria; ao sair dela, volta para a lista de escalas. */
  protected gerarMes(): void {
    this.router.navigate(['/repertorios/gerar-mes'], { state: { returnUrl: '/repertorios' } });
  }
}
