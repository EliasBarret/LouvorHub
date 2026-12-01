import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { SeletorEquipeComponent } from '../etapas/seletor-equipe.component';
import { chaveEquipe, plural } from '../nova-escala.dominio';
import { NovaEscalaStore } from '../nova-escala.store';
import { FolhaComponent } from './folha.component';

/** Folha com a equipe de uma música (modo "por música"). */
@Component({
  selector: 'app-ne-equipe-musica-folha',
  imports: [FolhaComponent, SeletorEquipeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './equipe-musica-folha.component.html',
  styleUrl: './equipe-musica-folha.component.scss',
})
export class EquipeMusicaFolhaComponent {
  protected readonly store = inject(NovaEscalaStore);

  protected readonly musicaId = computed(() => {
    const folha = this.store.folha();
    return folha?.tipo === 'equipeMusica' ? folha.musicaId : undefined;
  });

  private readonly indice = computed(() =>
    this.store.rascunho().musicas.findIndex((musica) => musica.musicaId === this.musicaId()),
  );

  protected readonly titulo = computed(() => {
    const indice = this.indice();
    const musica = this.store.rascunho().musicas[indice];
    return musica ? `${indice + 1}. ${musica.titulo}` : 'Equipe da música';
  });

  protected readonly podeCopiar = computed(() => this.indice() > 0);
  protected readonly podeAplicar = computed(
    () => this.indice() >= 0 && this.indice() < this.store.rascunho().musicas.length - 1,
  );

  /** Confirmação da última ação; some quando a equipe da música muda de novo. */
  private readonly ultimaAcao = signal<{ texto: string; equipe: string } | null>(null);
  protected readonly mensagem = computed(() => {
    const acao = this.ultimaAcao();
    const id = this.musicaId();
    return acao && id !== undefined && acao.equipe === chaveEquipe(this.store.equipeDaMusica(id)) ? acao.texto : '';
  });

  protected copiarDaAnterior(): void {
    const id = this.musicaId();
    if (id === undefined) return;
    this.store.copiarEquipeDaAnterior(id);
    this.registrar(id, 'Equipe copiada da música anterior.');
  }

  protected aplicarAsSeguintes(): void {
    const id = this.musicaId();
    if (id === undefined) return;
    const total = this.store.aplicarEquipeAsSeguintes(id);
    this.registrar(id, `Equipe aplicada a ${plural(total, 'música seguinte', 'músicas seguintes')}.`);
  }

  private registrar(musicaId: number, texto: string): void {
    this.ultimaAcao.set({ texto, equipe: chaveEquipe(this.store.equipeDaMusica(musicaId)) });
  }
}
