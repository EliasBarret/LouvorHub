import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { CatalogoService } from '../../services/catalogo.service';
import { ArtistaCatalogo, FiltroCuradoria, StatusArtistaCatalogo } from '../../models';
import { CapaMusicaComponent } from '../biblioteca/capa-musica.component';
import { mensagemDeErro, normalizar } from '../biblioteca/biblioteca.util';

interface Aba {
  id: FiltroCuradoria;
  rotulo: string;
  dica: string;
}

const ABAS: Aba[] = [
  {
    id: 'revisar',
    rotulo: 'Revisar',
    dica: 'Artistas com álbuns fora do gospel ou com poucos dados: só aparecem as músicas de álbuns gospel. Confie para mostrar todas ou bloqueie para esconder tudo.',
  },
  {
    id: 'confiavel',
    rotulo: 'Confiáveis',
    dica: 'Todas as músicas destes artistas aparecem na busca (menos as de letra explícita).',
  },
  {
    id: 'bloqueado',
    rotulo: 'Bloqueados',
    dica: 'Nenhuma música destes artistas aparece na busca nem nas sugestões.',
  },
];

const AVISO_ACAO: Record<StatusArtistaCatalogo, string> = {
  confiavel: 'agora é confiável',
  bloqueado: 'foi bloqueado',
  automatico: 'voltou para o filtro automático',
};

/** Curadoria do catálogo gospel (ADM): ajusta os artistas que o filtro automático classificou errado. */
@Component({
  selector: 'app-curadoria-artistas',
  imports: [RouterLink, CapaMusicaComponent],
  templateUrl: './curadoria-artistas.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CuradoriaArtistasComponent {
  private readonly catalogo = inject(CatalogoService);
  private readonly destroyRef = inject(DestroyRef);
  private carga?: Subscription;

  protected readonly abas = ABAS;
  protected readonly aba = signal<FiltroCuradoria>('revisar');
  protected readonly artistas = signal<ArtistaCatalogo[]>([]);
  protected readonly carregando = signal(false);
  protected readonly erro = signal('');
  protected readonly erroAcao = signal('');
  protected readonly anuncio = signal('');
  protected readonly filtro = signal('');
  /** Id do artista com ação em andamento. */
  protected readonly salvando = signal<number | null>(null);

  protected readonly abaAtual = computed(() => ABAS.find((a) => a.id === this.aba())!);
  protected readonly visiveis = computed(() => {
    const termo = normalizar(this.filtro());
    return termo ? this.artistas().filter((a) => normalizar(a.nome).includes(termo)) : this.artistas();
  });

  constructor() {
    this.carregar();
  }

  protected escolherAba(aba: FiltroCuradoria): void {
    if (aba === this.aba()) return;
    this.aba.set(aba);
    this.filtro.set('');
    this.carregar();
  }

  protected carregar(): void {
    this.carga?.unsubscribe();
    this.carregando.set(true);
    this.erro.set('');
    this.erroAcao.set('');
    this.artistas.set([]);
    this.carga = this.catalogo
      .artistas(this.aba())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.artistas.set(res.data ?? []);
          this.carregando.set(false);
        },
        error: (erro: unknown) => {
          this.erro.set(mensagemDeErro(erro, 'Não foi possível carregar os artistas.'));
          this.carregando.set(false);
        },
      });
  }

  protected digitarFiltro(evento: Event): void {
    this.filtro.set((evento.target as HTMLInputElement).value);
  }

  protected definir(artista: ArtistaCatalogo, status: StatusArtistaCatalogo): void {
    if (this.salvando() !== null) return;
    this.salvando.set(artista.id);
    this.erroAcao.set('');
    this.catalogo
      .definirStatus(artista.id, status)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.salvando.set(null);
          this.artistas.update((lista) => lista.filter((a) => a.id !== artista.id));
          this.anuncio.set(`${artista.nome} ${AVISO_ACAO[status]}.`);
        },
        error: (erro: unknown) => {
          this.salvando.set(null);
          this.erroAcao.set(mensagemDeErro(erro, `Não foi possível atualizar ${artista.nome}. Tente de novo.`));
        },
      });
  }

  protected resumo(artista: ArtistaCatalogo): string {
    const gospel = `${artista.albunsGospel} ${artista.albunsGospel === 1 ? 'álbum gospel' : 'álbuns gospel'}`;
    return artista.albunsOutros ? `${gospel} · ${artista.albunsOutros} de outros gêneros` : gospel;
  }
}
