import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse, HttpEvent, HttpEventType, HttpResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { YouTubePlayer } from '@angular/youtube-player';
import { Observable, Subscription, filter, map } from 'rxjs';
import { AnaliseAcordes, ApiResponse, MotivoFalhaAnalise } from '../../../models';
import { AcordesService, emAndamento } from '../../../services/acordes.service';
import { ArquivosAudioLocaisService, hashDoArquivo } from '../../../services/arquivos-audio-locais.service';
import { formatarTempo, indiceNoTempo, montarCompassos } from '../../../utils/acordes-grade';
import { OpcoesExibicao, SEM_ACORDE, acordeExibido, transporTom } from '../../../utils/acordes-teoria';
import { mensagemDoErro } from '../../../utils/mensagem-erro';
import { AcordeComponent } from '../acorde.component';
import { tituloDaAnalise } from '../detectar-acordes.component';
import { linkDoVideo, miniaturaDoVideo } from '../link-youtube';

type Vista = 'carregando' | 'nao-encontrada' | 'erro' | 'processando' | 'falhou' | 'player';

interface Falha {
  icone: string;
  titulo: string;
  texto: string;
}

/** Trecho da faixa rolante ou acorde de um compasso, já no tom/capo escolhido. */
interface AcordeExibido {
  inicio: number;
  texto: string;
  vazio: boolean;
}

interface BlocoDaFaixa extends AcordeExibido {
  largura: number;
}

interface CompassoExibido {
  indice: number;
  inicio: number;
  fim: number;
  batidas: number[];
  acordes: AcordeExibido[];
}

interface LinhaDaGrade {
  indice: number;
  inicio: number;
  compassos: CompassoExibido[];
}

/** Pixels por segundo na faixa rolante. */
const PX_POR_SEGUNDO = 16;
const PULO_SEG = 5;
const VELOCIDADES = [1, 0.75, 0.5];
const TRANSPOSICAO_MAXIMA = 11;
const CAPO_MAXIMO = 9;
const COMPASSOS_POR_LINHA = 4;
const INTERVALO_RELOGIO_MS = 100;
/** Depois que o usuário rola a grade, a rolagem automática espera um pouco. */
const PAUSA_ROLAGEM_AUTOMATICA_MS = 4000;
/** Estados do player do YouTube que contam como "tocando" (reproduzindo e carregando). */
const YT_TOCANDO = new Set([1, 3]);
const BARRAS_DA_ONDA = 64;

const FALHA_PADRAO: Falha = {
  icone: 'error_outline',
  titulo: 'Algo deu errado ao detectar os acordes.',
  texto: 'Tente novamente em alguns minutos.',
};

export const FALHAS: Record<MotivoFalhaAnalise, Falha> = {
  download_bloqueado: {
    icone: 'cloud_off',
    titulo: 'Não conseguimos baixar o áudio deste vídeo.',
    texto: 'O YouTube às vezes bloqueia o download pelo nosso servidor. Envie o arquivo de áudio da música e analisamos por ele.',
  },
  video_indisponivel: {
    icone: 'videocam_off',
    titulo: 'Este vídeo não está disponível.',
    texto: 'Ele pode ser privado, ter restrição de idade ou de região, ou ter sido removido. Envie o arquivo de áudio da música.',
  },
  duracao_excedida: {
    icone: 'timer_off',
    titulo: 'A música passa do limite de 12 minutos.',
    texto: 'Envie um arquivo de áudio só com a música, com até 12 minutos.',
  },
  formato_invalido: {
    icone: 'music_off',
    titulo: 'Não conseguimos ler este arquivo de áudio.',
    texto: 'Ele pode estar corrompido ou num formato que não reconhecemos. Tente um MP3, M4A ou WAV.',
  },
  erro_analise: FALHA_PADRAO,
  tempo_esgotado: {
    icone: 'hourglass_disabled',
    titulo: 'A análise demorou demais e foi cancelada.',
    texto: 'Tente novamente. Se acontecer de novo, envie o arquivo de áudio da música.',
  },
  servidor_ocupado: {
    icone: 'hourglass_top',
    titulo: 'O analisador está ocupado agora.',
    texto: 'Há muitas músicas na fila. Tente novamente em alguns minutos.',
  },
  worker_indisponivel: {
    icone: 'cloud_off',
    titulo: 'O analisador está fora do ar no momento.',
    texto: 'Tente novamente mais tarde.',
  },
};

/** Motivos em que repetir com a mesma fonte não adianta. */
const SEM_NOVA_TENTATIVA = new Set<MotivoFalhaAnalise>(['duracao_excedida', 'formato_invalido']);
/** Motivos do YouTube em que o caminho é enviar o arquivo. */
const MELHOR_ENVIAR_ARQUIVO = new Set<MotivoFalhaAnalise>(['download_bloqueado', 'video_indisponivel', 'duracao_excedida']);

export function falhaDaAnalise(motivo: MotivoFalhaAnalise | null): Falha {
  return (motivo && FALHAS[motivo]) || FALHA_PADRAO;
}

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

/** Junta vizinhos que ficaram iguais depois de transpor/simplificar. */
function juntarIguais<T extends AcordeExibido>(lista: T[], juntar: (anterior: T, atual: T) => void): T[] {
  const resultado: T[] = [];
  for (const item of lista) {
    const anterior = resultado[resultado.length - 1];
    if (anterior && anterior.texto === item.texto) juntar(anterior, item);
    else resultado.push(item);
  }
  return resultado;
}

function respostaDoUpload(
  evento: HttpEvent<ApiResponse<AnaliseAcordes>>,
): evento is HttpResponse<ApiResponse<AnaliseAcordes>> {
  return evento.type === HttpEventType.Response;
}

/** Acompanhamento da análise e player com os acordes no tempo da música. */
@Component({
  selector: 'app-analise-acordes',
  imports: [RouterLink, DecimalPipe, NgTemplateOutlet, YouTubePlayer, AcordeComponent],
  templateUrl: './analise-acordes.component.html',
  styleUrls: ['../acordes-comum.scss', './analise-acordes.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'aoTeclar($event)' },
})
export class AnaliseAcordesComponent {
  private readonly acordes = inject(AcordesService);
  private readonly arquivosLocais = inject(ArquivosAudioLocaisService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);

  private readonly youtube = viewChild(YouTubePlayer);
  private readonly audio = viewChild<ElementRef<HTMLAudioElement>>('audio');
  private readonly grade = viewChild<ElementRef<HTMLElement>>('grade');

  protected readonly formatarTempo = formatarTempo;
  protected readonly pxPorSegundo = PX_POR_SEGUNDO;
  protected readonly playerVars = { playsinline: 1, rel: 0 } as const;
  /** Alturas da onda decorativa do áudio enviado. */
  protected readonly onda = Array.from(
    { length: BARRAS_DA_ONDA },
    (_, i) => 18 + Math.abs(Math.sin(i * 1.7) * 26 + Math.sin(i * 0.4) * 10),
  );
  protected readonly batidasDoCompasso = [0, 1, 2, 3];

  protected readonly vista = signal<Vista>('carregando');
  protected readonly analise = signal<AnaliseAcordes | null>(null);
  protected readonly erroCarga = signal('');
  protected readonly demorando = signal(false);
  protected readonly tentando = signal(false);
  protected readonly erroAcao = signal('');

  protected readonly arquivo = signal<File | null>(null);
  protected readonly urlAudio = signal<string | null>(null);
  protected readonly verificandoArquivo = signal(false);
  protected readonly erroArquivo = signal('');
  protected readonly erroVideo = signal('');

  protected readonly tempo = signal(0);
  private readonly duracaoMidia = signal(0);
  protected readonly tocando = signal(false);
  private readonly arrastando = signal(false);

  protected readonly transposicao = signal(0);
  protected readonly capotraste = signal(0);
  protected readonly simplificar = signal(false);
  protected readonly velocidade = signal(1);
  protected readonly loopA = signal<number | null>(null);
  protected readonly loopB = signal<number | null>(null);
  protected readonly ajustesAbertos = signal(false);

  // ---- Dados da análise ----

  protected readonly titulo = computed(() => {
    const a = this.analise();
    return a ? tituloDaAnalise(a) : '';
  });
  protected readonly ehYoutube = computed(() => this.analise()?.origem === 'youtube');
  protected readonly miniatura = computed(() => {
    const id = this.analise()?.youtubeId;
    return id ? miniaturaDoVideo(id) : null;
  });
  protected readonly linkExterno = computed(() => {
    const a = this.analise();
    if (!a) return null;
    return a.youtubeId ? linkDoVideo(a.youtubeId) : a.linkReferencia;
  });
  protected readonly falha = computed(() => falhaDaAnalise(this.analise()?.motivoFalha ?? null));
  protected readonly podeTentarDeNovo = computed(() => {
    const a = this.analise();
    if (!a || (a.motivoFalha && SEM_NOVA_TENTATIVA.has(a.motivoFalha))) return false;
    return a.origem === 'youtube' ? !!a.youtubeId : !!this.arquivo();
  });
  protected readonly enviarArquivoPrimeiro = computed(() => {
    const a = this.analise();
    return !!a && (a.origem === 'upload' || (!!a.motivoFalha && MELHOR_ENVIAR_ARQUIVO.has(a.motivoFalha)));
  });

  private readonly trechos = computed(() => this.analise()?.acordes ?? []);
  private readonly duracaoDaAnalise = computed(() => {
    const trechos = this.trechos();
    return Math.max(this.analise()?.duracaoSeg ?? 0, trechos.length ? trechos[trechos.length - 1].fim : 0);
  });
  protected readonly duracao = computed(() => this.duracaoMidia() || this.duracaoDaAnalise());

  private readonly opcoes = computed<OpcoesExibicao>(() => ({
    tomOriginal: this.analise()?.tomDetectado ?? null,
    transposicao: this.transposicao(),
    capotraste: this.capotraste(),
    simplificar: this.simplificar(),
  }));

  protected readonly blocos = computed<BlocoDaFaixa[]>(() => {
    const opcoes = this.opcoes();
    const blocos = this.trechos().map((t) => ({
      inicio: t.inicio,
      largura: (t.fim - t.inicio) * PX_POR_SEGUNDO,
      texto: acordeExibido(t.acorde, opcoes),
      vazio: t.acorde === SEM_ACORDE,
    }));
    return juntarIguais(blocos, (anterior, atual) => (anterior.largura += atual.largura));
  });

  private readonly compassos = computed(() => {
    const a = this.analise();
    return a?.status === 'concluida' ? montarCompassos(this.trechos(), a.batidas, a.bpm, a.duracaoSeg) : [];
  });

  private readonly compassosExibidos = computed<CompassoExibido[]>(() => {
    const opcoes = this.opcoes();
    return this.compassos().map((c) => ({
      indice: c.indice,
      inicio: c.inicio,
      fim: c.fim,
      batidas: c.batidas,
      acordes: juntarIguais(
        c.acordes.map((x) => ({
          inicio: x.inicio,
          texto: acordeExibido(x.acorde, opcoes),
          vazio: x.acorde === SEM_ACORDE,
        })),
        () => undefined,
      ),
    }));
  });

  protected readonly linhas = computed<LinhaDaGrade[]>(() => {
    const linhas: LinhaDaGrade[] = [];
    for (const compasso of this.compassosExibidos()) {
      if (compasso.indice % COMPASSOS_POR_LINHA === 0) {
        linhas.push({ indice: linhas.length, inicio: compasso.inicio, compassos: [] });
      }
      linhas[linhas.length - 1].compassos.push(compasso);
    }
    return linhas;
  });

  // ---- Posição na música ----

  protected readonly indiceBloco = computed(() => indiceNoTempo(this.blocos(), this.tempo()));
  protected readonly acordeAgora = computed(() => {
    const bloco = this.blocos()[this.indiceBloco()];
    return bloco && !bloco.vazio ? bloco.texto : null;
  });
  protected readonly acordeProximo = computed(() => {
    const blocos = this.blocos();
    for (let i = this.indiceBloco() + 1; i < blocos.length; i++) {
      if (!blocos[i].vazio) return blocos[i].texto;
    }
    return null;
  });

  protected readonly indiceCompasso = computed(() => indiceNoTempo(this.compassosExibidos(), this.tempo()));
  protected readonly acordeAtivoNoCompasso = computed(() => {
    const compasso = this.compassosExibidos()[this.indiceCompasso()];
    return compasso ? Math.max(0, indiceNoTempo(compasso.acordes, this.tempo())) : -1;
  });
  /** Batida (0–3) do compasso atual, para o indicador de pulso. */
  protected readonly batidaAtual = computed(() => {
    const compasso = this.compassosExibidos()[this.indiceCompasso()];
    if (!compasso || !this.tocando()) return -1;
    const t = this.tempo();
    if (compasso.batidas.length) {
      return Math.min(3, compasso.batidas.filter((b) => b <= t).length - 1);
    }
    return Math.min(3, Math.floor(((t - compasso.inicio) / (compasso.fim - compasso.inicio)) * 4));
  });

  protected readonly deslocamentoDaFaixa = computed(() => -this.tempo() * PX_POR_SEGUNDO);
  protected readonly progresso = computed(() => {
    const duracao = this.duracao();
    return duracao ? limitar((this.tempo() / duracao) * 100, 0, 100) : 0;
  });

  // ---- Ajustes ----

  protected readonly tomSoando = computed(() => {
    const tom = this.analise()?.tomDetectado;
    return tom ? transporTom(tom, this.transposicao()) : null;
  });
  protected readonly tomDaForma = computed(() => {
    const tom = this.analise()?.tomDetectado;
    return tom ? transporTom(tom, this.transposicao() - this.capotraste()) : null;
  });
  protected readonly transposicaoTexto = computed(() => {
    const v = this.transposicao();
    return v > 0 ? `+${v}` : String(v);
  });
  protected readonly bpmTocando = computed(() => {
    const bpm = this.analise()?.bpm;
    return bpm ? Math.round(bpm * this.velocidade()) : null;
  });
  protected readonly totalDeCompassos = computed(() => this.compassos().length);
  protected readonly velocidadeTexto = computed(() => `${this.velocidade().toLocaleString('pt-BR')}×`);

  protected readonly loopTexto = computed(() => (this.loopA() !== null && this.loopB() === null ? 'A–…' : 'A–B'));
  protected readonly loopDescricao = computed(() => {
    const a = this.loopA();
    const b = this.loopB();
    if (a === null) return 'Toque para marcar o início';
    if (b === null) return `Início em ${formatarTempo(a)} · toque no fim do trecho`;
    return `${formatarTempo(a)} → ${formatarTempo(b)} · toque para desligar`;
  });
  protected readonly loopNaBarra = computed(() => {
    const a = this.loopA();
    const duracao = this.duracao();
    if (a === null || !duracao) return null;
    const b = this.loopB() ?? a + 0.5;
    return { inicio: (a / duracao) * 100, largura: ((b - a) / duracao) * 100 };
  });

  private idAtual = 0;
  private acompanhamento: Subscription | null = null;
  private tentativa: Subscription | null = null;
  private ultimaRolagemManual = 0;
  private bloqueioDeTela: WakeLockSentinel | null = null;

  constructor() {
    this.route.paramMap
      .pipe(
        map((params) => Number(params.get('id'))),
        takeUntilDestroyed(),
      )
      .subscribe((id) => this.abrir(id));

    // Relógio fora da zona: 10 leituras por segundo não precisam disparar a detecção de mudanças do app inteiro.
    this.zone.runOutsideAngular(() => {
      const relogio = setInterval(() => this.marcarTempo(), INTERVALO_RELOGIO_MS);
      this.destroyRef.onDestroy(() => clearInterval(relogio));
    });

    // Mantém o compasso atual à vista enquanto a música toca.
    effect(() => {
      const indice = this.indiceCompasso();
      const caixa = this.grade()?.nativeElement;
      if (!caixa || indice < 0 || !untracked(this.tocando)) return;
      if (Date.now() - this.ultimaRolagemManual < PAUSA_ROLAGEM_AUTOMATICA_MS) return;
      const linha = caixa.querySelector<HTMLElement>(`[data-linha="${Math.floor(indice / COMPASSOS_POR_LINHA)}"]`);
      if (!linha) return;
      const alvo = Math.max(0, linha.offsetTop - caixa.clientHeight / 3);
      if (Math.abs(caixa.scrollTop - alvo) > linha.offsetHeight / 2) {
        caixa.scrollTo({ top: alvo, behavior: 'smooth' });
      }
    });

    // Tela acesa enquanto toca (para tocar junto com o celular na estante).
    effect(() => {
      if (this.tocando()) void this.manterTelaAcesa();
      else this.liberarTela();
    });

    this.destroyRef.onDestroy(() => {
      this.acompanhamento?.unsubscribe();
      this.tentativa?.unsubscribe();
      this.liberarAudio();
      this.liberarTela();
    });
  }

  // ---- Carregamento ----

  private abrir(id: number): void {
    this.idAtual = id;
    this.reiniciarPlayer();
    this.analise.set(null);
    this.erroAcao.set('');
    if (!Number.isInteger(id) || id <= 0) {
      this.vista.set('nao-encontrada');
      return;
    }
    this.vista.set('carregando');
    this.acompanhar(id);
  }

  protected recarregar(): void {
    this.vista.set('carregando');
    this.acompanhar(this.idAtual);
  }

  private acompanhar(id: number): void {
    this.acompanhamento?.unsubscribe();
    this.demorando.set(false);
    this.acompanhamento = this.acordes.acompanhar(id).subscribe({
      next: (analise) => this.aoReceber(analise),
      error: (falha: unknown) => {
        if (falha instanceof HttpErrorResponse && falha.status === 404) {
          this.vista.set('nao-encontrada');
          return;
        }
        this.erroCarga.set(mensagemDoErro(falha, 'Não foi possível carregar a análise.'));
        this.vista.set('erro');
      },
      complete: () => {
        const analise = this.analise();
        if (analise && emAndamento(analise.status)) this.demorando.set(true);
      },
    });
  }

  private aoReceber(analise: AnaliseAcordes): void {
    this.analise.set(analise);
    if (analise.origem === 'upload' && !this.arquivo()) {
      const arquivo = this.arquivosLocais.obter(analise.id);
      if (arquivo) this.usarArquivo(arquivo);
    }
    if (emAndamento(analise.status)) this.vista.set('processando');
    else this.vista.set(analise.status === 'falhou' ? 'falhou' : 'player');
  }

  // ---- Falha ----

  protected tentarNovamente(): void {
    const analise = this.analise();
    if (!analise || this.tentando()) return;
    const arquivo = this.arquivo();
    let pedido: Observable<AnaliseAcordes>;
    if (analise.origem === 'youtube' && analise.youtubeId) {
      pedido = this.acordes.analisarYoutube(linkDoVideo(analise.youtubeId)).pipe(map((r) => r.data));
    } else if (arquivo) {
      pedido = this.acordes.analisarUpload(arquivo, analise.linkReferencia ?? undefined).pipe(
        filter(respostaDoUpload),
        map((r) => r.body!.data),
      );
    } else {
      return;
    }
    this.tentando.set(true);
    this.erroAcao.set('');
    this.tentativa?.unsubscribe();
    this.tentativa = pedido.subscribe({
      next: (nova) => {
        this.tentando.set(false);
        if (nova.id !== analise.id) {
          if (arquivo) this.arquivosLocais.guardar(nova.id, arquivo);
          void this.router.navigate(['/acordes', nova.id]);
          return;
        }
        this.aoReceber(nova);
        if (emAndamento(nova.status)) this.acompanhar(nova.id);
      },
      error: (falha: unknown) => {
        this.tentando.set(false);
        this.erroAcao.set(mensagemDoErro(falha, 'Não foi possível tentar de novo. Tente mais tarde.'));
      },
    });
  }

  /** Abre o envio de arquivo na tela inicial, com o link do vídeo como referência. */
  protected enviarArquivo(): void {
    const analise = this.analise();
    const link = analise?.youtubeId ? linkDoVideo(analise.youtubeId) : analise?.linkReferencia;
    void this.router.navigate(['/acordes'], { queryParams: link ? { enviar: 1, link } : { enviar: 1 } });
  }

  // ---- Arquivo local (upload) ----

  protected async aoEscolherArquivo(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const arquivo = entrada.files?.[0];
    entrada.value = '';
    const analise = this.analise();
    if (!arquivo || !analise) return;
    this.erroArquivo.set('');
    this.verificandoArquivo.set(true);
    try {
      // crypto.subtle só existe em contexto seguro (https/localhost); fora dele, aceita sem conferir.
      if (analise.hashArquivo && globalThis.crypto?.subtle) {
        if ((await hashDoArquivo(arquivo)) !== analise.hashArquivo) {
          this.erroArquivo.set(`Este não é o mesmo arquivo da análise. Selecione "${this.titulo()}".`);
          return;
        }
      }
      this.arquivosLocais.guardar(analise.id, arquivo);
      this.usarArquivo(arquivo);
    } catch {
      this.erroArquivo.set('Não foi possível ler este arquivo.');
    } finally {
      this.verificandoArquivo.set(false);
    }
  }

  private usarArquivo(arquivo: File): void {
    this.liberarAudio();
    this.arquivo.set(arquivo);
    this.urlAudio.set(URL.createObjectURL(arquivo));
  }

  private liberarAudio(): void {
    const url = this.urlAudio();
    if (url) URL.revokeObjectURL(url);
    this.urlAudio.set(null);
    this.arquivo.set(null);
  }

  // ---- Reprodução ----

  private reiniciarPlayer(): void {
    this.liberarAudio();
    this.tempo.set(0);
    this.duracaoMidia.set(0);
    this.tocando.set(false);
    this.loopA.set(null);
    this.loopB.set(null);
    this.erroVideo.set('');
    this.erroArquivo.set('');
  }

  protected alternar(): void {
    if (this.tocando()) {
      if (this.ehYoutube()) this.youtube()?.pauseVideo();
      else this.audio()?.nativeElement.pause();
      return;
    }
    if (this.ehYoutube()) {
      this.youtube()?.playVideo();
    } else {
      this.audio()
        ?.nativeElement.play()
        .catch(() => this.tocando.set(false));
    }
  }

  protected irPara(segundos: number): void {
    const alvo = limitar(segundos, 0, this.duracao() || segundos);
    if (this.ehYoutube()) {
      this.youtube()?.seekTo(alvo, true);
    } else {
      const audio = this.audio()?.nativeElement;
      if (audio) audio.currentTime = alvo;
    }
    this.tempo.set(alvo);
  }

  protected pular(segundos: number): void {
    this.irPara(this.tempo() + segundos);
  }

  private lerTempo(): number | null {
    if (this.ehYoutube()) return this.youtube()?.getCurrentTime() ?? null;
    return this.audio()?.nativeElement.currentTime ?? null;
  }

  private marcarTempo(): void {
    if (this.vista() !== 'player' || this.arrastando()) return;
    const t = this.lerTempo();
    if (t === null) return;
    const a = this.loopA();
    const b = this.loopB();
    if (a !== null && b !== null && this.tocando() && t >= b) {
      this.irPara(a);
      return;
    }
    if (Math.abs(t - this.tempo()) > 0.01) this.tempo.set(t);
  }

  protected aoMudarEstadoDoVideo(evento: YT.OnStateChangeEvent): void {
    this.tocando.set(YT_TOCANDO.has(evento.data));
    const duracao = this.youtube()?.getDuration();
    if (duracao) this.duracaoMidia.set(duracao);
  }

  protected aoVideoPronto(): void {
    this.aplicarVelocidade();
    const duracao = this.youtube()?.getDuration();
    if (duracao) this.duracaoMidia.set(duracao);
  }

  protected aoErroDoVideo(evento: YT.OnErrorEvent): void {
    const naoIncorporavel = evento.data === 101 || evento.data === 150;
    this.erroVideo.set(
      naoIncorporavel
        ? 'O dono deste vídeo não permite tocá-lo fora do YouTube. Abra o vídeo no YouTube e acompanhe a grade por aqui.'
        : 'Não foi possível tocar este vídeo aqui. A grade de acordes continua disponível.',
    );
  }

  protected aoCarregarAudio(): void {
    const audio = this.audio()?.nativeElement;
    if (!audio) return;
    if (Number.isFinite(audio.duration)) this.duracaoMidia.set(audio.duration);
    this.aplicarVelocidade();
  }

  // ---- Barra de progresso ----

  private tempoNaBarra(evento: PointerEvent): number {
    const barra = (evento.currentTarget as HTMLElement).getBoundingClientRect();
    return limitar((evento.clientX - barra.left) / barra.width, 0, 1) * this.duracao();
  }

  protected aoPressionarBarra(evento: PointerEvent): void {
    if (!this.duracao()) return;
    (evento.currentTarget as HTMLElement).setPointerCapture(evento.pointerId);
    this.arrastando.set(true);
    this.tempo.set(this.tempoNaBarra(evento));
  }

  protected aoArrastarBarra(evento: PointerEvent): void {
    if (this.arrastando()) this.tempo.set(this.tempoNaBarra(evento));
  }

  protected aoSoltarBarra(evento: PointerEvent): void {
    if (!this.arrastando()) return;
    this.arrastando.set(false);
    this.irPara(this.tempoNaBarra(evento));
  }

  protected aoCancelarArraste(): void {
    this.arrastando.set(false);
  }

  protected aoTocarNaOnda(evento: MouseEvent): void {
    const onda = (evento.currentTarget as HTMLElement).getBoundingClientRect();
    this.irPara(limitar((evento.clientX - onda.left) / onda.width, 0, 1) * this.duracao());
  }

  protected aoRolarGrade(): void {
    this.ultimaRolagemManual = Date.now();
  }

  // ---- Ajustes ----

  protected transpor(delta: number): void {
    this.transposicao.update((v) => limitar(v + delta, -TRANSPOSICAO_MAXIMA, TRANSPOSICAO_MAXIMA));
  }

  protected mudarCapo(delta: number): void {
    this.capotraste.update((v) => limitar(v + delta, 0, CAPO_MAXIMO));
  }

  protected trocarVelocidade(): void {
    const atual = VELOCIDADES.indexOf(this.velocidade());
    this.velocidade.set(VELOCIDADES[(atual + 1) % VELOCIDADES.length]);
    this.aplicarVelocidade();
  }

  private aplicarVelocidade(): void {
    const velocidade = this.velocidade();
    if (this.ehYoutube()) {
      this.youtube()?.setPlaybackRate(velocidade);
      return;
    }
    const audio = this.audio()?.nativeElement;
    if (audio) {
      audio.defaultPlaybackRate = velocidade;
      audio.playbackRate = velocidade;
    }
  }

  /** 1º toque marca o início (no começo do compasso), 2º o fim (no fim do compasso), 3º desliga. */
  protected alternarLoop(): void {
    const compasso = this.compassosExibidos()[this.indiceCompasso()];
    const t = this.tempo();
    const a = this.loopA();
    if (a === null || this.loopB() !== null) {
      this.loopA.set(a === null ? (compasso?.inicio ?? t) : null);
      this.loopB.set(null);
      return;
    }
    const fim = compasso?.fim ?? t;
    if (fim > a) {
      this.loopB.set(fim);
    } else {
      this.loopA.set(compasso?.inicio ?? t);
    }
  }

  // ---- Teclado e tela ----

  protected aoTeclar(evento: KeyboardEvent): void {
    if (evento.key === 'Escape' && this.ajustesAbertos()) {
      this.ajustesAbertos.set(false);
      return;
    }
    if (this.vista() !== 'player' || evento.ctrlKey || evento.metaKey || evento.altKey) return;
    const alvo = evento.target as HTMLElement | null;
    if (alvo?.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (evento.key === ' ' && !alvo?.closest('button, a, [role="slider"]')) {
      evento.preventDefault();
      this.alternar();
    } else if (evento.key === 'ArrowLeft' || evento.key === 'ArrowRight') {
      evento.preventDefault();
      this.pular(evento.key === 'ArrowLeft' ? -PULO_SEG : PULO_SEG);
    }
  }

  private async manterTelaAcesa(): Promise<void> {
    if (this.bloqueioDeTela || !('wakeLock' in navigator)) return;
    try {
      this.bloqueioDeTela = await navigator.wakeLock.request('screen');
      this.bloqueioDeTela.addEventListener('release', () => (this.bloqueioDeTela = null));
    } catch {
      // Sem permissão (ex.: aba em segundo plano): segue sem manter a tela acesa.
    }
  }

  private liberarTela(): void {
    void this.bloqueioDeTela?.release();
    this.bloqueioDeTela = null;
  }
}
