import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AlternativaMembroSugerido, AlternativaMusicaSugerida } from '../../../models';
import { AvatarMembroComponent } from '../etapas/avatar-membro.component';
import { opcoesParaMembro, opcoesParaMusica } from '../nova-escala.geracao';
import { NovaEscalaStore } from '../nova-escala.store';
import { FolhaComponent } from './folha.component';

/** Folha "Trocar": as próximas melhores opções do gerador para uma música ou pessoa sugerida. */
@Component({
  selector: 'app-ne-trocar-folha',
  imports: [FolhaComponent, AvatarMembroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trocar-folha.component.html',
  styleUrl: './trocar-folha.component.scss',
})
export class TrocarFolhaComponent {
  protected readonly store = inject(NovaEscalaStore);

  private readonly alvo = computed(() => {
    const folha = this.store.folha();
    return folha?.tipo === 'trocar' ? folha : null;
  });

  protected readonly musicaAtual = computed(() => {
    const alvo = this.alvo();
    if (alvo?.item !== 'musica') return null;
    return this.store.rascunho().musicas.find((m) => m.musicaId === alvo.id) ?? null;
  });

  protected readonly membroAtual = computed(() => {
    const alvo = this.alvo();
    if (alvo?.item !== 'membro') return null;
    const escalado = this.store.equipe().find((m) => m.usuarioId === alvo.id);
    if (!escalado) return null;
    return { funcao: escalado.funcao, nome: this.store.membrosPorId().get(alvo.id)?.nome ?? 'Pessoa escalada' };
  });

  protected readonly opcoesMusica = computed(() => {
    const alvo = this.alvo();
    return alvo?.item === 'musica' ? opcoesParaMusica(this.store.rascunho(), alvo.id) : [];
  });

  protected readonly opcoesMembro = computed(() => {
    const alvo = this.alvo();
    if (alvo?.item !== 'membro') return [];
    return opcoesParaMembro(this.store.rascunho(), alvo.id).map((opcao) => ({
      ...opcao,
      membro: this.store.membrosPorId().get(opcao.usuarioId) ?? null,
    }));
  });

  protected readonly titulo = computed(() => {
    const membro = this.membroAtual();
    return membro ? `Trocar ${membro.funcao.toLowerCase()}` : 'Trocar música';
  });

  protected escolherMusica(opcao: AlternativaMusicaSugerida): void {
    const alvo = this.alvo();
    if (alvo?.item !== 'musica') return;
    this.store.trocarMusica(alvo.id, opcao);
    this.store.fecharFolha();
  }

  protected escolherMembro(opcao: AlternativaMembroSugerido): void {
    const alvo = this.alvo();
    if (alvo?.item !== 'membro') return;
    this.store.trocarMembro(alvo.id, opcao);
    this.store.fecharFolha();
  }
}
