import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { equipeDaMusica, mesmaEquipe, musicasComEquipeDiferente, ordenarEquipe } from '../nova-escala.dominio';
import { MusicaDoRascunho } from '../nova-escala.models';
import { NovaEscalaStore } from '../nova-escala.store';
import { AvatarMembroComponent } from './avatar-membro.component';
import { PessoaEscalada, pessoaEscalada } from './equipe-apoio';
import { ConducaoMusicaComponent } from './conducao-musica.component';
import { SeletorEquipeComponent } from './seletor-equipe.component';

interface CartaoMusica {
  musica: MusicaDoRascunho;
  ordem: number;
  /** Em relação à música anterior; a primeira não tem. */
  relacao: 'igual' | 'muda' | null;
  equipe: PessoaEscalada[];
}

/** Etapa 3 — Equipe: mesma equipe em todas as músicas ou equipe por música. */
@Component({
  selector: 'app-ne-etapa-equipe',
  imports: [SeletorEquipeComponent, AvatarMembroComponent, ConducaoMusicaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './etapa-equipe.component.html',
  styleUrl: './etapa-equipe.component.scss',
})
export class EtapaEquipeComponent {
  protected readonly store = inject(NovaEscalaStore);

  protected readonly aviso = signal('');
  protected readonly mesma = computed(() => this.store.rascunho().modo === 'mesma');

  protected readonly cartoes = computed<CartaoMusica[]>(() => {
    const rascunho = this.store.rascunho();
    const membros = this.store.membrosPorId();
    return rascunho.musicas.map((musica, indice) => {
      const equipe = equipeDaMusica(rascunho, musica.musicaId);
      const anterior = indice > 0 ? equipeDaMusica(rascunho, rascunho.musicas[indice - 1].musicaId) : null;
      return {
        musica,
        ordem: indice + 1,
        relacao: anterior === null ? null : mesmaEquipe(equipe, anterior) ? 'igual' : 'muda',
        equipe: ordenarEquipe(equipe).map((escalado) => pessoaEscalada(escalado, membros)),
      };
    });
  });

  protected readonly sonoplastia = computed(() => {
    const nomes = this.store.sonoplastas();
    if (nomes.length === 0) return '';
    return `${nomes.join(', ')} · ${nomes.length === 1 ? 'escalado' : 'escalados'} automaticamente`;
  });

  protected alternarModo(): void {
    const unificando = !this.mesma() && musicasComEquipeDiferente(this.store.rascunho()) > 0;
    this.store.alternarModo();
    this.aviso.set(unificando ? 'Equipes unificadas: todos passam a tocar todas as músicas.' : '');
  }

  protected editarEquipe(musicaId: number): void {
    this.store.abrirFolha({ tipo: 'equipeMusica', musicaId });
  }
}
