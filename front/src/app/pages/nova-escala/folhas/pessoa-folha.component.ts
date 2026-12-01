import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AvatarMembroComponent } from '../etapas/avatar-membro.component';
import { ConfirmarIndisponivelComponent } from '../etapas/confirmar-indisponivel.component';
import {
  EscalaPendente,
  SituacaoNaData,
  funcoesDaIgreja,
  normalizarBusca,
  pedidoDeConfirmacao,
  situacaoNaData,
} from '../etapas/equipe-apoio';
import { equipeDaMusica } from '../nova-escala.dominio';
import { MembroEquipe } from '../nova-escala.models';
import { NovaEscalaStore } from '../nova-escala.store';
import { FolhaComponent } from './folha.component';

interface LinhaPessoa {
  membro: MembroEquipe;
  /** Função em que a pessoa já está escalada. */
  escalada: string | null;
  situacao: SituacaoNaData | null;
  /** Funções cadastradas da pessoa. */
  proprias: string[];
  /** As demais funções oferecidas: instrumentos da igreja e vocal. */
  outras: string[];
  rotulo: string;
}

/** Folha "Adicionar outra pessoa": qualquer membro em qualquer função (inclui quem não tem instrumento cadastrado). */
@Component({
  selector: 'app-ne-pessoa-folha',
  imports: [FolhaComponent, AvatarMembroComponent, ConfirmarIndisponivelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pessoa-folha.component.html',
  styleUrl: './pessoa-folha.component.scss',
})
export class PessoaFolhaComponent {
  protected readonly store = inject(NovaEscalaStore);

  protected readonly termo = signal('');
  /** Pessoa com a escolha de função aberta. */
  protected readonly aberto = signal<number | null>(null);
  protected readonly outrasAbertas = signal(false);
  protected readonly pendente = signal<EscalaPendente | null>(null);

  /** Música editada quando a folha foi aberta pela equipe de uma música. */
  private readonly musicaId = computed(() => {
    const folha = this.store.folha();
    return folha?.tipo === 'pessoa' ? folha.musicaId : undefined;
  });

  private readonly equipe = computed(() => {
    const id = this.musicaId();
    const rascunho = this.store.rascunho();
    return id === undefined ? rascunho.equipe : equipeDaMusica(rascunho, id);
  });

  protected readonly contexto = computed(() => {
    const id = this.musicaId();
    const rascunho = this.store.rascunho();
    if (id === undefined || rascunho.modo === 'mesma') return 'A pessoa escolhida toca todas as músicas.';
    const musica = rascunho.musicas.find((m) => m.musicaId === id);
    return musica ? `A pessoa escolhida toca só em “${musica.titulo}”.` : '';
  });

  protected readonly linhas = computed<LinhaPessoa[]>(() => {
    const busca = normalizarBusca(this.termo());
    const funcaoDe = new Map(this.equipe().map((escalado) => [escalado.usuarioId, escalado.funcao]));
    const disponibilidade = this.store.disponibilidade();
    const oferecidas = funcoesDaIgreja(this.store.instrumentos());

    return this.store
      .membros()
      .filter((membro) => !busca || normalizarBusca(membro.nome).includes(busca))
      .map((membro): LinhaPessoa => {
        const escalada = funcaoDe.get(membro.usuarioId) ?? null;
        const situacao = situacaoNaData(disponibilidade.get(membro.usuarioId));
        const outras = oferecidas.filter((funcao) => !membro.funcoes.includes(funcao));
        // Função de uma escala antiga que não está mais na lista: segue visível para poder ser trocada.
        if (escalada && !membro.funcoes.includes(escalada) && !outras.includes(escalada)) outras.unshift(escalada);
        const rotulo = [
          membro.nome,
          membro.funcoes.length > 0 ? membro.funcoes.join(', ') : 'sem instrumento cadastrado',
          escalada ? `escalado em ${escalada}` : '',
          situacao?.texto ?? '',
        ]
          .filter(Boolean)
          .join(', ');
        return { membro, escalada, situacao, proprias: membro.funcoes, outras, rotulo };
      });
  });

  protected digitar(evento: Event): void {
    this.termo.set((evento.target as HTMLInputElement).value);
  }

  protected alternarAberto(linha: LinhaPessoa): void {
    const abrindo = this.aberto() !== linha.membro.usuarioId;
    this.aberto.set(abrindo ? linha.membro.usuarioId : null);
    this.outrasAbertas.set(abrindo && linha.escalada !== null && !linha.proprias.includes(linha.escalada));
  }

  protected escolher(linha: LinhaPessoa, funcao: string): void {
    const pedido = pedidoDeConfirmacao(linha.membro, funcao, linha.situacao, this.equipe());
    if (pedido) {
      this.pendente.set(pedido);
      return;
    }
    this.aplicar(linha.membro.usuarioId, funcao);
  }

  protected confirmar(): void {
    const pedido = this.pendente();
    this.pendente.set(null);
    if (pedido) this.aplicar(pedido.usuarioId, pedido.funcao);
  }

  protected tirar(linha: LinhaPessoa): void {
    if (linha.escalada) this.aplicar(linha.membro.usuarioId, linha.escalada);
  }

  /** Quem veio da equipe de uma música volta para ela; senão a folha fecha. */
  protected fechar(): void {
    const id = this.musicaId();
    if (id === undefined) this.store.fecharFolha();
    else this.store.abrirFolha({ tipo: 'equipeMusica', musicaId: id });
  }

  /** Tocar na função em que a pessoa já está a tira; em outra, troca. */
  private aplicar(usuarioId: number, funcao: string): void {
    this.store.alternarMembro(usuarioId, funcao, this.musicaId());
    this.aberto.set(null);
  }
}
