import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { iconeDaFuncao } from '../../../utils/funcoes';
import { equipeDaMusica, ordenarEquipe, plural } from '../nova-escala.dominio';
import { MembroEquipe } from '../nova-escala.models';
import { NovaEscalaStore } from '../nova-escala.store';
import { AvatarMembroComponent } from './avatar-membro.component';
import { ConfirmarIndisponivelComponent } from './confirmar-indisponivel.component';
import {
  EscalaPendente,
  PessoaEscalada,
  SituacaoNaData,
  pedidoDeConfirmacao,
  pessoaEscalada,
  situacaoNaData,
} from './equipe-apoio';

const TODOS = 'Todos';

interface LinhaMembro {
  membro: MembroEquipe;
  selecionado: boolean;
  /** Função em que a pessoa já está escalada, quando não é a deste grupo. */
  escaladoEm: string | null;
  /** Todas as funções de quem toca mais de uma ("Violão · Guitarra"). */
  funcoesDaPessoa: string;
  situacao: SituacaoNaData | null;
  rotulo: string;
}

interface GrupoFuncao {
  funcao: string;
  icone: string;
  linhas: LinhaMembro[];
  escalados: number;
}

/**
 * Resumo de quem está escalado e lista de membros por função. Edita a equipe de todas as músicas
 * ou, com `musicaId`, a de uma música (modo "por música").
 */
@Component({
  selector: 'app-ne-seletor-equipe',
  imports: [AvatarMembroComponent, ConfirmarIndisponivelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './seletor-equipe.component.html',
  styleUrl: './seletor-equipe.component.scss',
})
export class SeletorEquipeComponent {
  protected readonly store = inject(NovaEscalaStore);

  readonly musicaId = input<number>();

  protected readonly todos = TODOS;
  protected readonly pendente = signal<EscalaPendente | null>(null);
  private readonly filtro = signal(TODOS);

  private readonly equipe = computed(() => {
    const id = this.musicaId();
    const rascunho = this.store.rascunho();
    return id === undefined ? rascunho.equipe : equipeDaMusica(rascunho, id);
  });

  protected readonly filtroAtivo = computed(() =>
    this.store.funcoes().includes(this.filtro()) ? this.filtro() : TODOS,
  );

  protected readonly escalados = computed<PessoaEscalada[]>(() =>
    ordenarEquipe(this.equipe()).map((escalado) => pessoaEscalada(escalado, this.store.membrosPorId())),
  );

  protected readonly avisoSemFuncao = computed(() => {
    const total = this.store.membrosSemFuncao().length;
    return total
      ? `${plural(total, 'membro sem instrumento cadastrado', 'membros sem instrumento cadastrado')} — use “Adicionar outra pessoa”.`
      : '';
  });

  protected readonly grupos = computed<GrupoFuncao[]>(() => {
    const filtro = this.filtroAtivo();
    const funcaoDe = new Map(this.equipe().map((escalado) => [escalado.usuarioId, escalado.funcao]));
    const disponibilidade = this.store.disponibilidade();
    const membrosPorFuncao = this.store.membrosPorFuncao();

    return this.store
      .funcoes()
      .filter((funcao) => filtro === TODOS || funcao === filtro)
      .map((funcao) => {
        const linhas = (membrosPorFuncao.get(funcao) ?? []).map((membro): LinhaMembro => {
          const atual = funcaoDe.get(membro.usuarioId);
          const situacao = situacaoNaData(disponibilidade.get(membro.usuarioId));
          const escaladoEm = atual !== undefined && atual !== funcao ? atual : null;
          const rotulo = [
            `${membro.nome}, ${funcao}`,
            escaladoEm ? `escalado em ${escaladoEm}` : '',
            situacao?.texto ?? '',
          ]
            .filter(Boolean)
            .join(', ');
          return {
            membro,
            selecionado: atual === funcao,
            escaladoEm,
            funcoesDaPessoa: membro.funcoes.length > 1 ? membro.funcoes.join(' · ') : '',
            situacao,
            rotulo,
          };
        });
        return {
          funcao,
          icone: iconeDaFuncao(funcao),
          linhas,
          escalados: linhas.filter((linha) => linha.selecionado).length,
        };
      });
  });

  protected filtrar(funcao: string): void {
    this.filtro.set(funcao);
  }

  /** Tocar escala; tocar em quem já está na função tira; em outra função, troca. */
  protected alternar(linha: LinhaMembro, funcao: string): void {
    const pedido = pedidoDeConfirmacao(linha.membro, funcao, linha.situacao, this.equipe());
    if (pedido) {
      this.pendente.set(pedido);
      return;
    }
    this.store.alternarMembro(linha.membro.usuarioId, funcao, this.musicaId());
  }

  protected confirmar(): void {
    const pedido = this.pendente();
    this.pendente.set(null);
    if (pedido) this.store.alternarMembro(pedido.usuarioId, pedido.funcao, this.musicaId());
  }

  protected remover(pessoa: PessoaEscalada): void {
    this.store.alternarMembro(pessoa.usuarioId, pessoa.funcao, this.musicaId());
  }

  protected limpar(): void {
    this.store.limparEquipe(this.musicaId());
  }

  protected adicionarOutraPessoa(): void {
    this.store.abrirFolha({ tipo: 'pessoa', musicaId: this.musicaId() });
  }
}
