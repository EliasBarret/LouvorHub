import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MusicaService } from '../../services/musica.service';
import { CatalogoService } from '../../services/catalogo.service';
import {
  FormatoMusica,
  Musica,
  MusicaForm,
  MusicaHistoricoItem,
  MusicaVersao,
  OrigemMusica,
  SugestaoBpm,
  VersaoMusicaForm,
} from '../../models';
import { getNavigationReturnUrl, getPreviousNavigationUrl } from '../../utils/navigation-return';
import { CapaMusicaComponent } from '../biblioteca/capa-musica.component';
import { formatarDuracao, mensagemDeErro, musicaExistente, rotulosDosTipos, TONS_PADRAO } from '../biblioteca/biblioteca.util';
import { EscalaEmAndamento, EscalaEmAndamentoService } from '../nova-escala/escala-em-andamento.service';
import { MontadorMedleyComponent } from '../cadastro-medley/montador-medley.component';
import {
  artistaSugerido,
  medleyValido,
  ParteMedley,
  partesDoMedley,
  partesParaEnvio,
  sequenciaDeTons,
  tituloSugerido,
  tomDaParte,
} from '../cadastro-medley/cadastro-medley.dominio';
import { VersaoFolhaComponent } from './versao-folha.component';

const MAX_VERSOES = 20;

type Etapa = 'partes' | 'dados';

interface VersaoRascunho extends VersaoMusicaForm {
  chave: number;
}

interface EdicaoVersao {
  /** null = versão nova. */
  indice: number | null;
  titulo: string;
  versao: VersaoMusicaForm;
}

type Dialogo = { tipo: 'excluir' } | { tipo: 'removerVersao'; indice: number; nome: string };

let proximaChave = 1;

function versaoVazia(nome: string, principal: boolean): VersaoMusicaForm {
  return {
    nome,
    principal,
    tom: '',
    tomFeminino: '',
    tipos: [],
    linkYoutube: '',
    linkSpotify: '',
    linkCifra: '',
    referencias: [],
    observacoes: '',
  };
}

function versaoDoServidor(v: MusicaVersao): VersaoMusicaForm {
  return {
    id: v.id,
    nome: v.nome,
    principal: v.principal,
    tom: v.tom ?? '',
    tomFeminino: v.tomFeminino ?? '',
    ...(v.bpm ? { bpm: v.bpm } : {}),
    ...(v.duracaoSeg ? { duracaoSeg: v.duracaoSeg } : {}),
    tipos: v.tipos ?? [],
    linkYoutube: v.linkYoutube ?? '',
    linkSpotify: v.linkSpotify ?? '',
    linkCifra: v.linkCifra ?? '',
    referencias: (v.referencias ?? []).map((r) => ({ descricao: r.descricao ?? '', url: r.url })),
    observacoes: v.observacoes ?? '',
  };
}

/**
 * "Revisar e salvar": o mesmo formulário serve para o cadastro manual, para a faixa escolhida no
 * catálogo gospel e para o medley (que antes passa pela etapa de montar as partes).
 */
@Component({
  selector: 'app-cadastro-musica',
  imports: [DatePipe, RouterLink, CapaMusicaComponent, MontadorMedleyComponent, VersaoFolhaComponent],
  templateUrl: './cadastro-musica.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CadastroMusicaComponent {
  private readonly musicaService = inject(MusicaService);
  private readonly catalogo = inject(CatalogoService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly escalaEmAndamento = inject(EscalaEmAndamentoService);

  // Precisam ser lidos durante a navegação (no construtor).
  private readonly previousUrl = getPreviousNavigationUrl(this.router);
  private readonly returnUrl: string;

  protected readonly id: number | null;
  /** Cadastro aberto a partir de uma escala: a música nova entra nela na volta. */
  protected readonly escala: EscalaEmAndamento | null;
  protected readonly maxVersoes = MAX_VERSOES;
  protected readonly formatarDuracao = formatarDuracao;
  protected readonly rotulosDosTipos = rotulosDosTipos;
  protected readonly tomDaParte = tomDaParte;

  protected readonly formato = signal<FormatoMusica>('musica');
  protected readonly etapa = signal<Etapa>('dados');
  protected readonly carregando = signal(false);
  protected readonly erroCarga = signal('');
  protected readonly avisoCatalogo = signal('');
  protected readonly salvando = signal(false);
  protected readonly salvo = signal(false);
  /** Vindo da escala: a música foi salva (ou já existia) e entra na escala na volta. */
  protected readonly separadaParaEscala = signal<'salva' | 'existente' | null>(null);
  protected readonly erroSalvar = signal('');
  protected readonly existenteId = signal<number | null>(null);
  protected readonly tentouSalvar = signal(false);
  protected readonly tons = signal<string[]>(TONS_PADRAO);

  protected readonly titulo = signal('');
  protected readonly artista = signal('');
  protected readonly observacoes = signal('');
  /** O título do medley acompanha as partes até a pessoa editá-lo. */
  private readonly tituloAutomatico = signal(true);
  protected readonly capaUrl = signal<string | null>(null);
  private capaOriginal: string | null = null;
  protected readonly origem = signal<OrigemMusica>('manual');
  private externoId: string | null = null;
  private isrc: string | null = null;
  private duracaoSeg: number | null = null;
  protected readonly sugestao = signal<SugestaoBpm | null>(null);

  protected readonly versoes = signal<VersaoRascunho[]>([]);
  protected readonly partes = signal<ParteMedley[]>([]);
  protected readonly biblioteca = signal<Musica[]>([]);
  protected readonly bibliotecaCarregando = signal(false);

  protected readonly historico = signal<MusicaHistoricoItem[]>([]);
  protected readonly historicoCarregado = signal(false);
  protected readonly edicao = signal<EdicaoVersao | null>(null);
  protected readonly dialogo = signal<Dialogo | null>(null);
  protected readonly excluindo = signal(false);

  protected readonly medley = computed(() => this.formato() === 'medley');
  protected readonly sequencia = computed(() => sequenciaDeTons(this.partes()));
  protected readonly podeContinuar = computed(() => medleyValido(this.partes()));

  protected readonly tituloPagina = computed(() => {
    if (this.medley()) {
      if (this.etapa() === 'partes') return this.id ? 'Partes do medley' : 'Criar medley';
      return this.id ? 'Editar medley' : 'Revisar medley';
    }
    return this.id ? 'Editar música' : 'Revisar e salvar';
  });

  protected readonly seloOrigem = computed(() => {
    if (this.medley()) return { texto: `Medley · ${this.partes().length} partes`, classe: 'info' };
    switch (this.origem()) {
      case 'deezer':
        return { texto: 'Dados do Deezer', classe: 'info' };
      case 'importacao':
        return { texto: 'Importada da planilha', classe: 'neutro' };
      default:
        return { texto: 'Cadastro manual', classe: 'neutro' };
    }
  });

  protected readonly erroTitulo = computed(() => {
    const titulo = this.titulo().trim();
    if (!titulo) return 'Informe o título.';
    return titulo.length > 200 ? 'Use até 200 caracteres.' : '';
  });
  protected readonly erroArtista = computed(() => {
    if (this.artista().trim()) return '';
    return this.medley() ? 'Informe quem canta o medley (cantora, ministério…).' : 'Informe o artista ou ministério.';
  });
  protected readonly erroPartes = computed(() =>
    this.medley() && !medleyValido(this.partes()) ? 'O medley precisa de 2 ou mais partes.' : '',
  );
  private readonly valido = computed(() => !this.erroTitulo() && !this.erroArtista() && !this.erroPartes());

  protected readonly nomesUsados = computed(() => {
    const edicao = this.edicao();
    return this.versoes()
      .filter((_, i) => i !== edicao?.indice)
      .map((v) => v.nome);
  });

  constructor() {
    const rota = this.route.snapshot;
    const id = rota.paramMap.get('id');
    this.id = id ? Number(id) : null;
    this.escala = this.id === null ? this.escalaEmAndamento.ler() : null;
    this.returnUrl = getNavigationReturnUrl(this.router, this.id ? '/musicas' : '/repertorios');

    this.musicaService
      .getTons()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => res.data?.length && this.tons.set(res.data), error: () => undefined });

    if (this.id) {
      this.carregarMusica(this.id);
      this.carregarHistorico(this.id);
      return;
    }

    this.versoes.set([this.comChave(versaoVazia('Original', true))]);
    const titulo = rota.queryParamMap.get('titulo');
    if (titulo) this.titulo.set(titulo.trim().slice(0, 200));

    if (rota.data['formato'] === 'medley') {
      this.formato.set('medley');
      this.etapa.set('partes');
      this.carregarBiblioteca();
      return;
    }

    const deezerId = rota.queryParamMap.get('deezerId');
    if (deezerId) this.preencherDoCatalogo(deezerId);
  }

  // ─── Carga ────────────────────────────────────────────────────────────────

  protected recarregar(): void {
    if (this.id) this.carregarMusica(this.id);
  }

  private carregarMusica(id: number): void {
    this.carregando.set(true);
    this.erroCarga.set('');
    this.musicaService
      .getMusicaById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const m = res.data;
          this.formato.set(m.formato ?? 'musica');
          this.titulo.set(m.titulo);
          this.tituloAutomatico.set(false);
          this.artista.set(m.artista ?? '');
          this.observacoes.set(m.observacoes ?? '');
          this.capaUrl.set(m.capaUrl ?? null);
          this.capaOriginal = m.capaUrl ?? null;
          this.origem.set(m.origem ?? 'manual');
          this.isrc = m.isrc ?? null;
          this.duracaoSeg = m.duracaoSeg ?? null;
          const versoes = m.versoes?.length
            ? [...m.versoes].sort((a, b) => a.ordem - b.ordem).map(versaoDoServidor)
            : [this.versaoDosCamposAntigos(m)];
          this.versoes.set(versoes.map((v) => this.comChave(v)));

          if (this.medley()) {
            const iniciais = partesDoMedley(m.partes ?? []);
            this.partes.set(iniciais);
            // Com a biblioteca, cada parte ganha as versões da música (para trocar a versão da parte).
            this.carregarBiblioteca((lista) => {
              if (this.partes() === iniciais) this.partes.set(partesDoMedley(m.partes ?? [], lista));
            });
          }
          this.carregando.set(false);
        },
        error: (erro: unknown) => {
          this.erroCarga.set(
            erro instanceof HttpErrorResponse && erro.status === 404
              ? 'Música não encontrada. Ela pode ter sido excluída.'
              : mensagemDeErro(erro, 'Não foi possível carregar a música.'),
          );
          this.carregando.set(false);
        },
      });
  }

  private carregarHistorico(id: number): void {
    this.musicaService
      .getMusicaHistorico(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.historico.set(res.data ?? []);
          this.historicoCarregado.set(true);
        },
        error: () => this.historicoCarregado.set(true),
      });
  }

  /** Música antiga, de antes das versões: os campos dela viram a versão "Original". */
  private versaoDosCamposAntigos(m: Musica): VersaoMusicaForm {
    return {
      ...versaoVazia('Original', true),
      tom: m.tom ?? '',
      tomFeminino: m.tomFeminino ?? '',
      ...(m.bpm ? { bpm: m.bpm } : {}),
      tipos: m.tipos ?? [],
      linkYoutube: m.linkYoutube ?? '',
      linkSpotify: m.linkSpotify ?? '',
    };
  }

  private carregarBiblioteca(aoCarregar?: (lista: Musica[]) => void): void {
    this.bibliotecaCarregando.set(true);
    this.musicaService
      .getMusicas(0, 1000, 'musica')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const lista = res.data?.conteudo ?? [];
          this.biblioteca.set(lista);
          this.bibliotecaCarregando.set(false);
          aoCarregar?.(lista);
        },
        error: () => this.bibliotecaCarregando.set(false),
      });
  }

  /** Faixa escolhida no catálogo: capa, título, artista, duração e link já vêm preenchidos. */
  private preencherDoCatalogo(externoId: string): void {
    this.carregando.set(true);
    this.catalogo
      .faixa(externoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const faixa = res.data;
          if (faixa.jaNaBiblioteca && faixa.musicaId) this.existenteId.set(faixa.musicaId);
          this.titulo.set(faixa.titulo);
          this.artista.set(faixa.artista);
          this.capaUrl.set(faixa.capaGrandeUrl || faixa.capaUrl || null);
          this.origem.set('deezer');
          this.externoId = faixa.externoId;
          this.isrc = faixa.isrc;
          this.duracaoSeg = faixa.duracaoSeg || null;
          this.sugestao.set(faixa.sugestoes);
          this.versoes.set([
            this.comChave({
              ...versaoVazia(faixa.versaoSugerida || 'Original', true),
              ...(faixa.duracaoSeg ? { duracaoSeg: faixa.duracaoSeg } : {}),
              referencias: faixa.link ? [{ descricao: 'Deezer', url: faixa.link }] : [],
            }),
          ]);
          this.carregando.set(false);
        },
        error: (erro: unknown) => {
          this.carregando.set(false);
          this.avisoCatalogo.set(
            erro instanceof HttpErrorResponse && erro.status === 404
              ? 'Essa faixa não está no catálogo gospel. Preencha os dados à mão.'
              : 'Não deu para trazer os dados do catálogo agora. Preencha à mão ou tente de novo mais tarde.',
          );
        },
      });
  }

  // ─── Campos ───────────────────────────────────────────────────────────────

  protected texto(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected editarTitulo(evento: Event): void {
    this.titulo.set(this.texto(evento));
    this.tituloAutomatico.set(false);
  }

  protected usarTituloSugerido(): void {
    this.titulo.set(tituloSugerido(this.partes()));
    this.tituloAutomatico.set(true);
  }

  protected removerCapa(): void {
    this.capaUrl.set(null);
  }

  // ─── Medley ───────────────────────────────────────────────────────────────

  protected continuarMedley(): void {
    if (!this.podeContinuar()) return;
    if (this.tituloAutomatico() || !this.titulo().trim()) {
      this.titulo.set(tituloSugerido(this.partes()));
      this.tituloAutomatico.set(true);
    }
    if (!this.artista().trim()) this.artista.set(artistaSugerido(this.partes()));
    this.etapa.set('dados');
    this.rolarParaOTopo();
  }

  protected editarPartes(): void {
    this.etapa.set('partes');
    this.rolarParaOTopo();
  }

  /** Nome da versão escolhida na parte, só quando a música tem mais de uma. */
  protected versaoDaParte(parte: ParteMedley): string {
    if (parte.versoes.length < 2) return '';
    return parte.versoes.find((v) => v.id === parte.versaoId)?.nome ?? '';
  }

  protected readonly tituloAlternativo = computed(() => {
    const sugerido = tituloSugerido(this.partes());
    return sugerido && sugerido !== this.titulo().trim() ? sugerido : '';
  });

  // ─── Versões ──────────────────────────────────────────────────────────────

  protected novaVersao(): void {
    if (this.versoes().length >= MAX_VERSOES) return;
    this.edicao.set({ indice: null, titulo: 'Nova versão', versao: versaoVazia('', this.versoes().length === 0) });
  }

  protected editarVersao(indice: number): void {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { chave, ...versao } = this.versoes()[indice];
    this.edicao.set({ indice, titulo: 'Editar versão', versao });
  }

  protected editarVersaoPrincipal(): void {
    const indice = this.versoes().findIndex((v) => v.principal);
    if (indice >= 0) this.editarVersao(indice);
  }

  /** Clonar é o atalho para "mesma música, outro tom/arranjo": copia tudo menos o nome. */
  protected clonarVersao(indice: number): void {
    if (this.versoes().length >= MAX_VERSOES) return;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { chave, id, ...base } = this.versoes()[indice];
    this.edicao.set({
      indice: null,
      titulo: `Nova versão a partir de “${base.nome}”`,
      versao: {
        ...base,
        nome: '',
        principal: false,
        tipos: [...base.tipos],
        referencias: base.referencias.map((r) => ({ ...r })),
      },
    });
  }

  protected tornarPrincipal(indice: number): void {
    this.versoes.update((lista) => lista.map((v, i) => ({ ...v, principal: i === indice })));
  }

  protected pedirRemocaoVersao(indice: number): void {
    if (this.versoes().length <= 1) return;
    const versao = this.versoes()[indice];
    if (versao?.id) {
      this.dialogo.set({ tipo: 'removerVersao', indice, nome: versao.nome });
    } else {
      this.removerVersao(indice);
    }
  }

  protected removerVersao(indice: number): void {
    this.dialogo.set(null);
    this.versoes.update((lista) => {
      const restantes = lista.filter((_, i) => i !== indice);
      if (restantes.length && !restantes.some((v) => v.principal)) restantes[0] = { ...restantes[0], principal: true };
      return restantes;
    });
  }

  protected aoSalvarVersao(versao: VersaoMusicaForm): void {
    const edicao = this.edicao();
    if (!edicao) return;
    const indice = edicao.indice;
    if (indice === null) {
      this.versoes.update((lista) => [...lista, this.comChave({ ...versao, principal: lista.length === 0 })]);
    } else {
      this.versoes.update((lista) =>
        lista.map((v, i) => (i === indice ? { ...versao, chave: v.chave, principal: v.principal } : v)),
      );
    }
    this.edicao.set(null);
  }

  // ─── Salvar e excluir ─────────────────────────────────────────────────────

  protected salvar(): void {
    this.tentouSalvar.set(true);
    this.erroSalvar.set('');
    if (this.salvando()) return;
    if (!this.valido()) {
      this.rolarParaOTopo();
      return;
    }

    const novo = this.id === null;
    const capa = this.capaUrl();
    const form: MusicaForm = {
      titulo: this.titulo().trim(),
      artista: this.artista().trim(),
      observacoes: this.observacoes().trim(),
      ...(novo ? { formato: this.formato(), origem: this.origem() } : {}),
      ...(novo && this.externoId ? { externoId: this.externoId } : {}),
      // Na edição, null apaga a capa que existia.
      ...(capa ? { capaUrl: capa } : !novo && this.capaOriginal ? { capaUrl: null } : {}),
      ...(this.isrc ? { isrc: this.isrc } : {}),
      ...(this.duracaoSeg ? { duracaoSeg: this.duracaoSeg } : {}),
      versoes: this.versoes().map((v) => this.versaoParaEnvio(v)),
      ...(this.medley() ? { partes: partesParaEnvio(this.partes()) } : {}),
    };

    this.salvando.set(true);
    const pedido$ = novo ? this.musicaService.createMusica(form) : this.musicaService.updateMusica(this.id!, form);
    pedido$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.salvando.set(false);
        this.salvo.set(true);
        if (novo && this.escala) {
          // Quem veio da escala escolhe quando voltar: pode cadastrar outras antes.
          this.separarParaEscala(res.data.id, 'salva');
          return;
        }
        setTimeout(() => this.voltarDepoisDeSalvar(), 700);
      },
      error: (erro: unknown) => {
        this.salvando.set(false);
        const existente = musicaExistente(erro);
        if (existente) this.existenteId.set(existente);
        this.erroSalvar.set(mensagemDeErro(erro, 'Não foi possível salvar. Tente novamente.'));
        this.rolarParaOTopo();
      },
    });
  }

  /** Só os campos do DTO (o back recusa campos a mais). */
  private versaoParaEnvio(v: VersaoRascunho): VersaoMusicaForm {
    return {
      ...(v.id ? { id: v.id } : {}),
      nome: v.nome,
      principal: v.principal,
      tom: v.tom,
      tomFeminino: v.tomFeminino,
      ...(v.bpm !== undefined && v.bpm !== null ? { bpm: v.bpm } : {}),
      ...(v.duracaoSeg ? { duracaoSeg: v.duracaoSeg } : {}),
      tipos: v.tipos,
      linkYoutube: v.linkYoutube,
      linkSpotify: v.linkSpotify,
      linkCifra: v.linkCifra,
      referencias: v.referencias.map((r) => ({ descricao: r.descricao, url: r.url })),
      observacoes: v.observacoes,
    };
  }

  protected pedirExclusao(): void {
    this.dialogo.set({ tipo: 'excluir' });
  }

  protected excluir(): void {
    if (!this.id || this.excluindo()) return;
    this.excluindo.set(true);
    this.musicaService
      .deleteMusica(this.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.excluindo.set(false);
          this.dialogo.set(null);
          this.router.navigate(['/musicas']);
        },
        error: (erro: unknown) => {
          this.excluindo.set(false);
          this.dialogo.set(null);
          this.erroSalvar.set(
            erro instanceof HttpErrorResponse && erro.status === 409
              ? mensagemDeErro(erro, 'Esta música está em uso e não pode ser excluída.')
              : 'Não foi possível excluir. A música pode estar em uso em repertórios.',
          );
          this.rolarParaOTopo();
        },
      });
  }

  // ─── Navegação ────────────────────────────────────────────────────────────

  /** A música já estava na biblioteca: em vez de cadastrar de novo, usa a existente na escala. */
  protected usarExistenteNaEscala(): void {
    const id = this.existenteId();
    if (id) this.separarParaEscala(id, 'existente');
  }

  protected voltarParaEscala(): void {
    if (this.escala) this.escalaEmAndamento.voltar(this.escala);
  }

  private separarParaEscala(musicaId: number, como: 'salva' | 'existente'): void {
    this.escalaEmAndamento.incluirMusica(musicaId);
    this.erroSalvar.set('');
    this.separadaParaEscala.set(como);
    this.rolarParaOTopo();
  }

  protected voltarDoCabecalho(): void {
    if (this.medley() && this.etapa() === 'partes' && this.id) {
      this.etapa.set('dados');
      return;
    }
    if (this.medley() && this.etapa() === 'dados' && !this.id) {
      this.editarPartes();
      return;
    }
    this.router.navigateByUrl(this.previousUrl ?? '/musicas', { state: { returnUrl: this.returnUrl } });
  }

  /** Volta para quem abriu o cadastro (repertório, escala…) ou para a biblioteca. */
  private voltarDepoisDeSalvar(): void {
    const anterior = this.previousUrl;
    if (anterior && !anterior.startsWith('/musicas')) {
      this.router.navigateByUrl(anterior, { state: { returnUrl: this.returnUrl } });
    } else {
      this.router.navigate(['/musicas']);
    }
  }

  private comChave(versao: VersaoMusicaForm): VersaoRascunho {
    return { ...versao, chave: proximaChave++ };
  }

  private rolarParaOTopo(): void {
    document.querySelector('.content-area')?.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
