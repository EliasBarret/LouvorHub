import { Injectable, Injector, Signal, computed, effect, inject, signal } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import {
  AlternativaMembroSugerido,
  AlternativaMusicaSugerida,
  ConfigGeracao,
  DisponibilidadeMembro,
  Igreja,
  MembroIgreja,
  Musica,
  PaletaCoresItem,
  PedidoSugestao,
  Repertorio,
  TipoCulto,
  UsoMusica,
} from '../../models';
import { AuthService } from '../../services/auth.service';
import { EscalaGeracaoService } from '../../services/escala-geracao.service';
import { IgrejaService } from '../../services/igreja.service';
import { IndisponibilidadeService } from '../../services/indisponibilidade.service';
import { MusicaService } from '../../services/musica.service';
import { RepertorioService } from '../../services/repertorio.service';
import { TiposCultoService } from '../../services/tipos-culto.service';
import { compararFuncoes, funcoesDoMembroIgreja } from '../../utils/funcoes';
import { EscalaEmAndamento } from './escala-em-andamento.service';
import {
  DialogoAberto,
  EscalaExistente,
  EtapaNovaEscala,
  FolhaAberta,
  MembroEquipe,
  MembroEscalado,
  RascunhoEscala,
} from './nova-escala.models';
import {
  OpcoesCopia,
  agruparEmBlocos,
  alternarMembro,
  brParaIso,
  calcularAlertas,
  comVersao,
  detalhesCompletos,
  diaDaSemana,
  equipeDaMusica,
  equipeUniao,
  hojeIso,
  membroEquipeDe,
  novaMusicaDoRascunho,
  ordenarEquipe,
  paraRepertorioForm,
  proximasDatas,
  rascunhoCopiadoDe,
  rascunhoDeRepertorio,
  rascunhoVazio,
} from './nova-escala.dominio';
import {
  BaseDaSugestao,
  aplicarSugestao,
  configDaSugestao,
  penalizarEscolhas,
  trocarMembroSugerido,
  trocarMusicaSugerida,
} from './nova-escala.geracao';

const CHAVE_RASCUNHO = 'louvorhub:nova-escala:v1';
const MESES_ANALISE_USO = 3;

/** Mensagem devolvida pela API (texto ou lista) ou, sem ela, uma mensagem padrão. */
function mensagemDaApi(erro: { error?: { mensagem?: string | string[] } } | null, padrao: string): string {
  const mensagem = erro?.error?.mensagem;
  return Array.isArray(mensagem) ? mensagem.join(' ') : mensagem ?? padrao;
}

/** Estado e regras do assistente "Nova escala". Fornecido pelo componente da página. */
@Injectable()
export class NovaEscalaStore {
  private readonly tiposCultoService = inject(TiposCultoService);
  private readonly igrejaService = inject(IgrejaService);
  private readonly musicaService = inject(MusicaService);
  private readonly repertorioService = inject(RepertorioService);
  private readonly indisponibilidadeService = inject(IndisponibilidadeService);
  private readonly injector = inject(Injector);
  private readonly auth = inject(AuthService);

  /** Só a geração automática usa a API de escalas: o serviço é resolvido na primeira vez que precisar. */
  private get geracaoService(): EscalaGeracaoService {
    return this.injector.get(EscalaGeracaoService);
  }

  // ─── Estado ────────────────────────────────────────────────────────────────

  private readonly _rascunho = signal<RascunhoEscala>(rascunhoVazio());
  readonly rascunho: Signal<RascunhoEscala> = this._rascunho.asReadonly();

  readonly etapa = signal<EtapaNovaEscala>(0);
  /** Folha aberta no momento (só uma por vez). */
  readonly folha = signal<FolhaAberta | null>(null);
  readonly dialogo = signal<DialogoAberto | null>(null);
  readonly carregando = signal(true);
  readonly erroCarga = signal('');
  readonly enviando = signal(false);
  readonly erroEnvio = signal('');
  /** O rascunho foi recuperado do aparelho (aviso na tela). */
  readonly rascunhoRecuperado = signal(false);
  /** Na volta da biblioteca: músicas que entraram na escala e quantas não deu para trazer. */
  readonly voltaDaBiblioteca = signal<{ titulos: string[]; falhas: number } | null>(null);
  /** Geração automática em andamento e o último erro dela. */
  readonly gerando = signal(false);
  readonly erroGeracao = signal('');

  readonly igrejas = signal<Igreja[]>([]);
  private readonly todosTiposCulto = signal<TipoCulto[]>([]);
  private readonly todosMembros = signal<MembroIgreja[]>([]);
  readonly instrumentos = signal<string[]>([]);
  readonly uso = signal<Map<number, UsoMusica>>(new Map());
  readonly disponibilidade = signal<Map<number, DisponibilidadeMembro>>(new Map());
  readonly escalasExistentes = signal<EscalaExistente[]>([]);
  /** Escalas recentes da igreja, usadas em "Copiar escala anterior". */
  readonly anteriores = signal<Repertorio[]>([]);

  private contextoToken = 0;
  private iniciado = false;
  private usuarioId = 0;

  // ─── Derivados ─────────────────────────────────────────────────────────────

  /** Cultos da igreja escolhida (os sem igreja valem para todas). */
  readonly tiposCulto = computed(() => {
    const igrejaId = this._rascunho().igrejaId;
    return this.todosTiposCulto().filter((t) => !t.igrejaId || t.igrejaId === igrejaId);
  });

  readonly tipoCulto = computed(() => {
    const { tipoCultoId } = this._rascunho();
    return this.todosTiposCulto().find((t) => t.id === tipoCultoId) ?? null;
  });

  /** Membros que podem ser escalados (sonoplastas são escalados automaticamente). */
  readonly membros = computed<MembroEquipe[]>(() =>
    this.todosMembros()
      .filter((m) => !this.ehSonoplasta(m))
      .map((m) => membroEquipeDe({ usuarioId: m.usuarioId, usuario: m.usuario }, funcoesDoMembroIgreja(m)))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
  );

  readonly membrosPorId = computed(() => new Map(this.membros().map((m) => [m.usuarioId, m])));

  readonly sonoplastas = computed(() =>
    this.todosMembros()
      .filter((m) => this.ehSonoplasta(m))
      .map((m) => m.usuario?.nome ?? '')
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'pt-BR')),
  );

  /** Funções que alguém da igreja pode exercer, na ordem de exibição. */
  readonly funcoes = computed(() =>
    [...new Set(this.membros().flatMap((m) => m.funcoes))].sort(compararFuncoes),
  );

  readonly membrosPorFuncao = computed(() => {
    const mapa = new Map<string, MembroEquipe[]>();
    for (const funcao of this.funcoes()) mapa.set(funcao, this.membros().filter((m) => m.funcoes.includes(funcao)));
    return mapa;
  });

  /** Membros sem instrumento cadastrado: só aparecem escolhendo a função na mão. */
  readonly membrosSemFuncao = computed(() => this.membros().filter((m) => m.funcoes.length === 0));

  readonly blocos = computed(() => agruparEmBlocos(this._rascunho().musicas));
  readonly equipe = computed(() => ordenarEquipe(equipeUniao(this._rascunho())));
  readonly detalhesOk = computed(() => detalhesCompletos(this._rascunho()));
  readonly editando = computed(() => this._rascunho().repertorioId !== null);
  readonly automatica = computed(() => this._rascunho().origem === 'automatica');
  /** Sugestão que originou a escala (parâmetros, avisos e alternativas do "Trocar"). */
  readonly sugestao = computed(() => this._rascunho().sugestao ?? null);

  readonly datasSugeridas = computed(() => {
    const dias = this.tipoCulto()?.diasSemana ?? [];
    return proximasDatas(dias, hojeIso(), 3);
  });

  readonly alertas = computed(() =>
    calcularAlertas(this._rascunho(), {
      hoje: hojeIso(),
      membros: this.membrosPorId(),
      disponibilidade: this.disponibilidade(),
      uso: this.uso(),
      escalasExistentes: this.escalasExistentes(),
    }),
  );

  readonly temBloqueio = computed(() => this.alertas().some((a) => a.nivel === 'bloqueio'));
  readonly alertasGraves = computed(() => this.alertas().filter((a) => a.nivel === 'grave'));

  constructor() {
    effect(() => {
      const r = this._rascunho();
      if (!this.iniciado || r.repertorioId !== null) return;
      this.salvarRascunho(r);
    });
  }

  // ─── Carga ─────────────────────────────────────────────────────────────────

  /** Carrega o contexto (igrejas, cultos, membros) e abre uma escala nova, existente, já gerada ou retomada. */
  iniciar(repertorioId?: number, rascunhoInicial?: RascunhoEscala, retomada?: EscalaEmAndamento): void {
    const usuario = this.auth.getUsuarioLogado();
    this.usuarioId = usuario?.id ?? 0;
    const igrejas$ =
      usuario?.perfil === 'ADM'
        ? this.igrejaService.getIgrejas().pipe(map((r) => r.data))
        : this.igrejaService.getIgrejasByUsuarioId(this.usuarioId).pipe(map((r) => r.data));

    forkJoin({
      igrejas: igrejas$,
      tipos: this.tiposCultoService.getAll().pipe(map((r) => r.data)),
      instrumentos: this.musicaService.getInstrumentos().pipe(
        map((r) => r.data),
        catchError(() => of([] as string[])),
      ),
      escala:
        repertorioId && !retomada
          ? this.repertorioService.getRepertorioById(repertorioId).pipe(map((r) => r.data))
          : of(null),
    }).subscribe({
      next: ({ igrejas, tipos, instrumentos, escala }) => {
        this.igrejas.set(igrejas);
        this.todosTiposCulto.set(tipos);
        this.instrumentos.set(instrumentos);

        if (retomada) {
          // Volta da biblioteca: a escala como estava ao sair, inclusive as alterações ainda não enviadas.
          this._rascunho.set(retomada.rascunho);
          this.etapa.set(detalhesCompletos(retomada.rascunho) ? 1 : 0);
        } else if (escala) {
          this._rascunho.set(rascunhoDeRepertorio(escala, tipos));
        } else if (rascunhoInicial && igrejas.some((i) => i.id === rascunhoInicial.igrejaId)) {
          // Escala gerada em outra tela (ex.: "Gerar o mês"): abre direto na Revisão.
          this._rascunho.set({ ...rascunhoVazio(), ...rascunhoInicial, repertorioId: null });
          this.etapa.set(3);
        } else {
          const salvo = this.lerRascunho();
          if (salvo && igrejas.some((i) => i.id === salvo.igrejaId)) {
            this._rascunho.set(salvo);
            this.rascunhoRecuperado.set(true);
          } else if (igrejas.length === 1) {
            this._rascunho.update((r) => ({ ...r, igrejaId: igrejas[0].id }));
          }
        }
        this.iniciado = true;
        this.carregando.set(false);
        this.carregarContextoDaIgreja();
        if (retomada) this.trazerDaBiblioteca(retomada.musicaIds);
      },
      error: () => {
        this.erroCarga.set('Não foi possível carregar os dados. Tente novamente.');
        this.carregando.set(false);
      },
    });
  }

  /** Acrescenta ao fim da lista as músicas separadas na biblioteca; as que já estão na escala ficam onde estão. */
  private trazerDaBiblioteca(musicaIds: number[]): void {
    if (musicaIds.length === 0) return;
    forkJoin(
      musicaIds.map((id) =>
        this.musicaService.getMusicaById(id).pipe(
          map((res) => res.data),
          catchError(() => of(null)),
        ),
      ),
    ).subscribe((musicas) => {
      const titulos: string[] = [];
      for (const musica of musicas) {
        if (!musica || this.temMusica(musica.id)) continue;
        this.alternarMusica(musica);
        titulos.push(musica.titulo);
      }
      this.voltaDaBiblioteca.set({ titulos, falhas: musicas.filter((m) => !m).length });
    });
  }

  /** Membros, uso das músicas, escalas existentes e disponibilidade da igreja/data atuais. */
  private carregarContextoDaIgreja(): void {
    const { igrejaId, repertorioId } = this._rascunho();
    const token = ++this.contextoToken;
    if (!igrejaId) {
      this.todosMembros.set([]);
      this.uso.set(new Map());
      this.escalasExistentes.set([]);
      this.anteriores.set([]);
      this.disponibilidade.set(new Map());
      return;
    }

    this.igrejaService.getMembros(igrejaId).subscribe({
      next: (res) => token === this.contextoToken && this.todosMembros.set(res.data),
      error: () => token === this.contextoToken && this.todosMembros.set([]),
    });
    this.musicaService
      .getUso({ igrejaId, meses: MESES_ANALISE_USO, excluirRepertorioId: repertorioId ?? undefined })
      .subscribe({
        next: (res) => token === this.contextoToken && this.uso.set(new Map(res.data.map((u) => [u.musicaId, u]))),
        error: () => token === this.contextoToken && this.uso.set(new Map()),
      });
    this.repertorioService.getRepertorios().subscribe({
      next: (res) => {
        if (token !== this.contextoToken) return;
        const daIgreja = res.data.conteudo.filter((r) => r.igrejaId === igrejaId);
        this.escalasExistentes.set(
          daIgreja.map((r) => ({ id: r.id, tipoCulto: r.tipoCulto, dataCulto: brParaIso(r.dataCulto) })),
        );
        const hoje = hojeIso();
        this.anteriores.set(
          daIgreja
            .filter((r) => brParaIso(r.dataCulto) <= hoje && r.id !== repertorioId)
            .sort((a, b) => brParaIso(b.dataCulto).localeCompare(brParaIso(a.dataCulto)))
            .slice(0, 8),
        );
      },
      error: () => {
        if (token !== this.contextoToken) return;
        this.escalasExistentes.set([]);
        this.anteriores.set([]);
      },
    });
    this.carregarDisponibilidade();
  }

  /** Quem está indisponível ou já escalado na data. Falhas só escondem os avisos. */
  carregarDisponibilidade(): void {
    const { igrejaId, dataCulto, repertorioId } = this._rascunho();
    if (!igrejaId || !dataCulto) {
      this.disponibilidade.set(new Map());
      return;
    }
    const token = this.contextoToken;
    this.indisponibilidadeService
      .getDisponibilidade(igrejaId, dataCulto, repertorioId ?? undefined)
      .subscribe({
        next: (res) =>
          token === this.contextoToken &&
          this.disponibilidade.set(new Map(res.data.map((d) => [d.usuarioId, d]))),
        error: () => token === this.contextoToken && this.disponibilidade.set(new Map()),
      });
  }

  // ─── Navegação ─────────────────────────────────────────────────────────────

  abrirFolha(folha: FolhaAberta): void {
    this.folha.set(folha);
  }

  fecharFolha(): void {
    this.folha.set(null);
  }

  abrirDialogo(dialogo: DialogoAberto): void {
    this.dialogo.set(dialogo);
  }

  fecharDialogo(): void {
    this.dialogo.set(null);
  }

  irParaEtapa(etapa: EtapaNovaEscala): boolean {
    if (etapa > 0 && !this.detalhesOk()) {
      this.etapa.set(0);
      return false;
    }
    this.etapa.set(etapa);
    return true;
  }

  proximaEtapa(): boolean {
    return this.irParaEtapa(Math.min(this.etapa() + 1, 3) as EtapaNovaEscala);
  }

  etapaAnterior(): void {
    this.etapa.set(Math.max(this.etapa() - 1, 0) as EtapaNovaEscala);
  }

  // ─── Etapa 1 · Detalhes ────────────────────────────────────────────────────

  escolherIgreja(igrejaId: number): void {
    if (this._rascunho().igrejaId === igrejaId) return;
    this.atualizar({ igrejaId, tipoCultoId: null, tipoCultoNome: '', equipe: [], equipePorMusica: {} });
    this.carregarContextoDaIgreja();
  }

  /** Preenche horários e, se a data atual não combina com o culto, sugere a próxima ocorrência. */
  escolherCulto(tipo: TipoCulto): void {
    const atual = this._rascunho();
    const dias = tipo.diasSemana ?? [];
    const dataCombina = !!atual.dataCulto && (dias.length === 0 || dias.includes(diaDaSemana(atual.dataCulto)));
    this.atualizar({
      tipoCultoId: tipo.id,
      tipoCultoNome: tipo.nome,
      horario: tipo.horario,
      horarioFim: tipo.horarioFim ?? '',
      dataCulto: dataCombina ? atual.dataCulto : proximasDatas(dias, hojeIso(), 1)[0] ?? atual.dataCulto,
    });
    this.carregarDisponibilidade();
  }

  escolherData(dataCulto: string): void {
    this.atualizar({ dataCulto });
    this.carregarDisponibilidade();
  }

  definirCampo<K extends 'horario' | 'horarioFim' | 'nome' | 'localCulto' | 'aviso' | 'pedirConfirmacao'>(
    campo: K,
    valor: RascunhoEscala[K],
  ): void {
    this.atualizar({ [campo]: valor } as Partial<RascunhoEscala>);
  }

  definirPaleta(paleta: PaletaCoresItem[]): void {
    this.atualizar({ paleta });
  }

  // ─── Etapa 2 · Músicas ─────────────────────────────────────────────────────

  temMusica(musicaId: number): boolean {
    return this._rascunho().musicas.some((m) => m.musicaId === musicaId);
  }

  /** Adiciona a música ao fim da lista ou, se já estiver, remove. */
  alternarMusica(musica: Musica): void {
    const r = this._rascunho();
    if (this.temMusica(musica.id)) {
      this.removerMusica(musica.id);
      return;
    }
    const nova = novaMusicaDoRascunho(musica, r.musicas);
    const anterior = r.musicas[r.musicas.length - 1];
    const equipePorMusica =
      r.modo === 'por_musica'
        ? { ...r.equipePorMusica, [musica.id]: [...(anterior ? r.equipePorMusica[anterior.musicaId] ?? [] : r.equipe)] }
        : r.equipePorMusica;
    this.atualizar({ musicas: [...r.musicas, nova], equipePorMusica });
  }

  removerMusica(musicaId: number): void {
    const r = this._rascunho();
    const { [musicaId]: _removida, ...restante } = r.equipePorMusica;
    this.atualizar({ musicas: r.musicas.filter((m) => m.musicaId !== musicaId), equipePorMusica: restante });
  }

  moverMusica(indice: number, delta: -1 | 1): void {
    const lista = [...this._rascunho().musicas];
    const destino = indice + delta;
    if (destino < 0 || destino >= lista.length) return;
    [lista[indice], lista[destino]] = [lista[destino], lista[indice]];
    this.atualizar({ musicas: lista });
  }

  definirMomento(musicaId: number, momento: string): void {
    this.atualizarMusica(musicaId, { momento, blocoDescricao: undefined });
  }

  definirTom(musicaId: number, tom: string): void {
    this.atualizarMusica(musicaId, { tom: tom.trim() });
  }

  definirVersao(musicaId: number, versaoId: number): void {
    this.atualizar({
      musicas: this._rascunho().musicas.map((m) => (m.musicaId === musicaId ? comVersao(m, versaoId) : m)),
    });
  }

  /** Quem conduz a música; tocar de novo em quem já conduz (ou `null`) tira a condução. */
  definirConducao(musicaId: number, usuarioId: number | null): void {
    const atual = this._rascunho().musicas.find((m) => m.musicaId === musicaId)?.conducaoId ?? null;
    this.atualizarMusica(musicaId, { conducaoId: usuarioId === atual ? null : usuarioId });
  }

  private atualizarMusica(musicaId: number, mudanca: Partial<RascunhoEscala['musicas'][number]>): void {
    this.atualizar({
      musicas: this._rascunho().musicas.map((m) => (m.musicaId === musicaId ? { ...m, ...mudanca } : m)),
    });
  }

  // ─── Etapa 3 · Equipe ──────────────────────────────────────────────────────

  /** "Mesma equipe" para "por música" copia a equipe atual para cada música; o inverso une todas. */
  alternarModo(): void {
    const r = this._rascunho();
    if (r.modo === 'mesma') {
      const equipePorMusica = Object.fromEntries(r.musicas.map((m) => [m.musicaId, [...r.equipe]]));
      this.atualizar({ modo: 'por_musica', equipePorMusica });
      return;
    }
    this.atualizar({ modo: 'mesma', equipe: [...equipeUniao(r)], equipePorMusica: {} });
  }

  /** Escala ou tira alguém. No modo "por música", `musicaId` indica a música editada. */
  alternarMembro(usuarioId: number, funcao: string, musicaId?: number): void {
    const r = this._rascunho();
    if (r.modo === 'mesma' || musicaId === undefined) {
      this.atualizar({ equipe: alternarMembro(r.equipe, usuarioId, funcao) });
      return;
    }
    this.atualizar({
      equipePorMusica: {
        ...r.equipePorMusica,
        [musicaId]: alternarMembro(r.equipePorMusica[musicaId] ?? [], usuarioId, funcao),
      },
    });
  }

  /** Tira a pessoa de toda a escala (todas as músicas). */
  removerMembro(usuarioId: number): void {
    const r = this._rascunho();
    const sem = (lista: MembroEscalado[]) => lista.filter((m) => m.usuarioId !== usuarioId);
    this.atualizar({
      equipe: sem(r.equipe),
      equipePorMusica: Object.fromEntries(Object.entries(r.equipePorMusica).map(([id, lista]) => [id, sem(lista)])),
    });
  }

  limparEquipe(musicaId?: number): void {
    const r = this._rascunho();
    if (r.modo === 'mesma' || musicaId === undefined) {
      this.atualizar({ equipe: [] });
      return;
    }
    this.atualizar({ equipePorMusica: { ...r.equipePorMusica, [musicaId]: [] } });
  }

  copiarEquipeDaAnterior(musicaId: number): void {
    const r = this._rascunho();
    const indice = r.musicas.findIndex((m) => m.musicaId === musicaId);
    if (indice <= 0) return;
    this.atualizar({
      equipePorMusica: {
        ...r.equipePorMusica,
        [musicaId]: [...(r.equipePorMusica[r.musicas[indice - 1].musicaId] ?? [])],
      },
    });
  }

  /** Aplica a equipe desta música a todas as seguintes. Devolve quantas foram alteradas. */
  aplicarEquipeAsSeguintes(musicaId: number): number {
    const r = this._rascunho();
    const indice = r.musicas.findIndex((m) => m.musicaId === musicaId);
    const seguintes = r.musicas.slice(indice + 1);
    const equipe = r.equipePorMusica[musicaId] ?? [];
    this.atualizar({
      equipePorMusica: {
        ...r.equipePorMusica,
        ...Object.fromEntries(seguintes.map((m) => [m.musicaId, [...equipe]])),
      },
    });
    return seguintes.length;
  }

  equipeDaMusica(musicaId: number): MembroEscalado[] {
    return equipeDaMusica(this._rascunho(), musicaId);
  }

  // ─── Começar de outra escala ───────────────────────────────────────────────

  copiarDe(origem: Repertorio, opcoes: OpcoesCopia): void {
    const novo = rascunhoCopiadoDe(origem, opcoes, this.todosTiposCulto(), hojeIso());
    this._rascunho.set({ ...novo, igrejaId: novo.igrejaId ?? this._rascunho().igrejaId });
    this.etapa.set(0);
    this.carregarContextoDaIgreja();
  }

  // ─── Geração automática ────────────────────────────────────────────────────

  /**
   * Gera a escala do culto e da data escolhidos e abre a Revisão. Emite `false` se falhar
   * (o motivo fica em `erroGeracao`). Nada é gravado: só "Enviar para aprovação" grava.
   */
  gerar(tipo: TipoCulto, data: string, config: ConfigGeracao, salvarPadrao: boolean): Observable<boolean> {
    const atual = this._rascunho();
    const igrejaId = atual.igrejaId;
    if (!igrejaId) return this.falharGeracao('Escolha a igreja para gerar a escala.');
    const base: BaseDaSugestao = {
      igrejaId,
      tipoCultoId: tipo.id,
      tipoCultoNome: tipo.nome,
      horario: tipo.horario,
      horarioFim: tipo.horarioFim ?? '',
      pedirConfirmacao: atual.pedirConfirmacao,
    };
    // Salvar o padrão é um extra: se falhar, a geração segue.
    const padrao$ = salvarPadrao
      ? this.geracaoService.salvarPreferencia(igrejaId, tipo.id, config).pipe(catchError(() => of(null)))
      : of(null);
    return padrao$.pipe(switchMap(() => this.pedirSugestao({ igrejaId, tipoCultoId: tipo.id, data, ...config }, base)));
  }

  /** "Gerar outra sugestão": mesma data e parâmetros, evitando o que está na escala agora. */
  gerarOutra(): Observable<boolean> {
    const r = this._rascunho();
    if (!r.igrejaId || !r.tipoCultoId || !r.dataCulto || !r.sugestao) {
      return this.falharGeracao('Abra "Ajustar parâmetros" para gerar de novo.');
    }
    const base: BaseDaSugestao = {
      igrejaId: r.igrejaId,
      tipoCultoId: r.tipoCultoId,
      tipoCultoNome: r.tipoCultoNome,
      horario: r.horario,
      horarioFim: r.horarioFim,
      pedirConfirmacao: r.pedirConfirmacao,
    };
    const pedido: PedidoSugestao = {
      igrejaId: r.igrejaId,
      tipoCultoId: r.tipoCultoId,
      data: r.dataCulto,
      ...configDaSugestao(r.sugestao),
      penalizar: penalizarEscolhas(r),
    };
    return this.pedirSugestao(pedido, base);
  }

  trocarMusica(musicaId: number, alternativa: AlternativaMusicaSugerida): void {
    this._rascunho.update((r) => trocarMusicaSugerida(r, musicaId, alternativa));
  }

  trocarMembro(usuarioId: number, alternativa: AlternativaMembroSugerido): void {
    this._rascunho.update((r) => trocarMembroSugerido(r, usuarioId, alternativa));
  }

  private pedirSugestao(pedido: PedidoSugestao, base: BaseDaSugestao): Observable<boolean> {
    this.gerando.set(true);
    this.erroGeracao.set('');
    return this.geracaoService.sugerir(pedido).pipe(
      map((res) => {
        this.gerando.set(false);
        this.aplicarGeracao(aplicarSugestao(this._rascunho(), res.data, base));
        return true;
      }),
      catchError((erro) => {
        this.gerando.set(false);
        return this.falharGeracao(mensagemDaApi(erro, 'Não foi possível gerar a escala. Tente novamente.'));
      }),
    );
  }

  /** Abre a Revisão com a escala gerada; recarrega só o contexto que depende da igreja e da data. */
  private aplicarGeracao(novo: RascunhoEscala): void {
    const antes = this._rascunho();
    this._rascunho.set(novo);
    this.etapa.set(3);
    if (novo.igrejaId !== antes.igrejaId) this.carregarContextoDaIgreja();
    else if (novo.dataCulto !== antes.dataCulto) this.carregarDisponibilidade();
  }

  private falharGeracao(mensagem: string): Observable<boolean> {
    this.erroGeracao.set(mensagem);
    return of(false);
  }

  // ─── Envio ─────────────────────────────────────────────────────────────────

  /** Cria ou atualiza o repertório (volta para aprovação do pastor) e limpa o rascunho local. */
  enviar(): Observable<number> {
    const r = this._rascunho();
    const form = paraRepertorioForm(r);
    this.enviando.set(true);
    this.erroEnvio.set('');
    const requisicao$ = r.repertorioId
      ? this.repertorioService.updateRepertorio(r.repertorioId, form)
      : this.repertorioService.createRepertorio(form);
    return requisicao$.pipe(
      map((res) => res.data.id),
      tap({
        next: () => {
          this.enviando.set(false);
          this.descartarRascunho();
        },
        error: (erro) => {
          this.enviando.set(false);
          this.erroEnvio.set(mensagemDaApi(erro, 'Não foi possível enviar a escala. Tente novamente.'));
        },
      }),
    );
  }

  // ─── Rascunho local ────────────────────────────────────────────────────────

  descartarRascunho(): void {
    localStorage.removeItem(this.chaveRascunho());
    this.rascunhoRecuperado.set(false);
  }

  /** Começa do zero, apagando o rascunho salvo. */
  recomecar(): void {
    this.descartarRascunho();
    const igrejas = this.igrejas();
    this._rascunho.set({ ...rascunhoVazio(), igrejaId: igrejas.length === 1 ? igrejas[0].id : null });
    this.etapa.set(0);
    this.carregarContextoDaIgreja();
  }

  private chaveRascunho(): string {
    return `${CHAVE_RASCUNHO}:${this.usuarioId}`;
  }

  private salvarRascunho(r: RascunhoEscala): void {
    try {
      localStorage.setItem(this.chaveRascunho(), JSON.stringify(r));
    } catch {
      // Sem espaço ou modo privado: o assistente segue funcionando sem rascunho.
    }
  }

  private lerRascunho(): RascunhoEscala | null {
    try {
      const bruto = localStorage.getItem(this.chaveRascunho());
      if (!bruto) return null;
      const salvo = JSON.parse(bruto) as RascunhoEscala;
      const vazio = rascunhoVazio();
      // Mescla com o rascunho vazio para tolerar campos novos em versões futuras.
      return { ...vazio, ...salvo, repertorioId: null, motivos: salvo.motivos ?? vazio.motivos };
    } catch {
      return null;
    }
  }

  // ─── Utilidades ────────────────────────────────────────────────────────────

  private atualizar(mudanca: Partial<RascunhoEscala>): void {
    this._rascunho.update((r) => ({ ...r, ...mudanca }));
  }

  private ehSonoplasta(membro: MembroIgreja): boolean {
    return membro.perfil === 'Sonoplasta' || membro.usuario?.perfil === 'Sonoplasta';
  }
}
