import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged, of } from 'rxjs';
import { catchError, map, startWith, switchMap, tap } from 'rxjs/operators';
import { Musica, TipoMusica } from '../../../models';
import { MusicaService } from '../../../services/musica.service';
import { CadastroRapidoMusicaComponent } from '../../cadastro-musica/cadastro-rapido-musica.component';
import { SeloUso, emOrdemAlfabetica, recentes, selosDeUso, sugestoes } from '../etapas/uso-musica';
import { hojeIso } from '../nova-escala.dominio';
import { NovaEscalaStore } from '../nova-escala.store';
import { FolhaComponent } from './folha.component';

const ESPERA_DA_BUSCA_MS = 300;
/** Quantas músicas a API devolve por consulta. */
const LIMITE_DA_API = 100;

const ABAS = [
  { id: 'sugestoes', rotulo: 'Sugestões', dica: 'Não tocadas há mais tempo.' },
  { id: 'recentes', rotulo: 'Recentes', dica: 'Tocadas nas últimas 4 semanas: cuidado com repetição.' },
  { id: 'todas', rotulo: 'Todas', dica: 'Em ordem alfabética.' },
] as const;

type Aba = (typeof ABAS)[number]['id'];

const ROTULO_DO_TIPO: Record<TipoMusica, string> = {
  Abertura: 'Abertura',
  Adoracao: 'Adoração',
  Ofertorio: 'Ofertório',
  Solo: 'Solo',
  Apelo: 'Apelo',
  DistribuicaoElementos: 'Distribuição',
};

interface ItemMusica {
  musica: Musica;
  /** "Artista · Tom G · Abertura, Adoração" */
  detalhe: string;
  selos: SeloUso[];
}

/** Folha "Adicionar músicas": abas Sugestões, Recentes e Todas, com busca. */
@Component({
  selector: 'app-ne-musicas-folha',
  imports: [FolhaComponent, CadastroRapidoMusicaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './musicas-folha.component.html',
  styleUrl: './musicas-folha.component.scss',
})
export class MusicasFolhaComponent {
  protected readonly store = inject(NovaEscalaStore);
  private readonly musicaService = inject(MusicaService);

  protected readonly abas = ABAS;
  protected readonly aba = signal<Aba>('sugestoes');
  protected readonly termo = signal('');
  protected readonly carregando = signal(true);
  protected readonly erro = signal(false);
  protected readonly cadastrando = signal(false);

  private readonly catalogo = signal<Musica[]>([]);
  /** Consulta cujo resultado está na tela (a lista não troca enquanto a próxima não chega). */
  private readonly consultaAplicada = signal('');
  private consultaAtual = '';
  private readonly digitado$ = new Subject<string>();
  private readonly consulta$ = new Subject<string>();

  protected readonly buscando = computed(() => this.consultaAplicada() !== '');
  protected readonly total = computed(() => this.store.rascunho().musicas.length);
  protected readonly escolhidas = computed(() => new Set(this.store.rascunho().musicas.map((m) => m.musicaId)));
  protected readonly truncada = computed(() => this.catalogo().length >= LIMITE_DA_API);
  protected readonly dica = computed(() => ABAS.find((aba) => aba.id === this.aba())?.dica ?? '');

  protected readonly itens = computed<ItemMusica[]>(() => {
    const uso = this.store.uso();
    const dataEscala = this.store.rascunho().dataCulto || hojeIso();
    const catalogo = this.catalogo();
    const aba = this.aba();
    const ordenadas =
      this.buscando() || aba === 'todas'
        ? emOrdemAlfabetica(catalogo)
        : aba === 'sugestoes'
          ? sugestoes(catalogo, uso, dataEscala)
          : recentes(catalogo, uso, dataEscala);

    return ordenadas.map((musica) => {
      const tipos = (musica.tipos ?? []).map((tipo) => ROTULO_DO_TIPO[tipo] ?? tipo).join(', ');
      return {
        musica,
        detalhe: [musica.artista, musica.tom ? `Tom ${musica.tom}` : '', tipos].filter(Boolean).join(' · '),
        // Sem histórico nenhum carregado não dá para afirmar que a música nunca foi tocada.
        selos: uso.size > 0 ? selosDeUso(uso.get(musica.id), dataEscala) : [],
      };
    });
  });

  protected readonly vazio = computed(() => {
    if (this.buscando()) return `Nenhuma música encontrada para “${this.consultaAplicada()}”.`;
    const mensagens: Record<Aba, string> = {
      sugestoes: 'Sem sugestões por enquanto. Veja a aba Todas.',
      recentes: 'Nenhuma música tocada nas últimas 4 semanas.',
      todas: 'Nenhuma música cadastrada.',
    };
    return mensagens[this.aba()];
  });

  constructor() {
    this.digitado$
      .pipe(debounceTime(ESPERA_DA_BUSCA_MS), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((consulta) => this.consulta$.next(consulta));

    this.consulta$
      .pipe(
        startWith(''),
        tap((consulta) => {
          this.consultaAtual = consulta;
          this.carregando.set(true);
          this.erro.set(false);
        }),
        switchMap((consulta) =>
          this.musicaService.buscarMusicas(consulta).pipe(
            map((resposta) => ({ consulta, musicas: resposta.data, falhou: false })),
            catchError(() => of({ consulta, musicas: [] as Musica[], falhou: true })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ consulta, musicas, falhou }) => {
        this.catalogo.set(musicas);
        this.consultaAplicada.set(consulta);
        this.erro.set(falhou);
        this.carregando.set(false);
      });
  }

  protected digitar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.termo.set(valor);
    this.digitado$.next(valor.trim());
  }

  protected tentarNovamente(): void {
    this.consulta$.next(this.consultaAtual);
  }

  protected alternar(musica: Musica): void {
    this.store.alternarMusica(musica);
  }

  protected incluirCadastrada(musica: Musica): void {
    this.store.alternarMusica(musica);
    this.store.fecharFolha();
  }
}
