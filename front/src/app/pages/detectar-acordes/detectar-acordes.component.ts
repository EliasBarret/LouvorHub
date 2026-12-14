import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, timer } from 'rxjs';
import { AnaliseAcordes, ResumoAnaliseAcordes } from '../../models';
import { AcordesService, emAndamento } from '../../services/acordes.service';
import { mensagemDoErro } from '../../utils/mensagem-erro';
import { formatarTempo } from '../../utils/acordes-grade';
import { EnviarAudioComponent } from './enviar-audio/enviar-audio.component';
import { ehLinkYoutube, miniaturaDoVideo } from './link-youtube';

type Filtro = 'todas' | 'youtube' | 'upload';

const FILTROS: { id: Filtro; rotulo: string }[] = [
  { id: 'todas', rotulo: 'Todas' },
  { id: 'youtube', rotulo: 'YouTube' },
  { id: 'upload', rotulo: 'Áudio enviado' },
];
const ATUALIZAR_LISTA_MS = 10_000;
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function tituloDaAnalise(a: Pick<ResumoAnaliseAcordes, 'titulo' | 'origem'>): string {
  return a.titulo?.trim() || (a.origem === 'upload' ? 'Áudio enviado' : 'Vídeo do YouTube');
}

/** "Hoje", "Ontem" ou "12 dez" (com o ano quando não for o atual). */
export function quando(iso: string, agora = new Date()): string {
  const data = new Date(iso);
  const dia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((dia(agora) - dia(data)) / 86_400_000);
  if (dias === 0) return 'Hoje';
  if (dias === 1) return 'Ontem';
  const base = `${data.getDate()} ${MESES[data.getMonth()]}`;
  return data.getFullYear() === agora.getFullYear() ? base : `${base} ${data.getFullYear()}`;
}

/** Início de "Detectar Acordes": link do YouTube ou upload, e o histórico do usuário. */
@Component({
  selector: 'app-detectar-acordes',
  imports: [RouterLink, DecimalPipe, EnviarAudioComponent],
  templateUrl: './detectar-acordes.component.html',
  styleUrls: ['./acordes-comum.scss', './detectar-acordes.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetectarAcordesComponent {
  private readonly acordes = inject(AcordesService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly filtros = FILTROS;
  protected readonly titulo = tituloDaAnalise;
  protected readonly quando = quando;
  protected readonly formatarTempo = formatarTempo;
  protected readonly miniatura = miniaturaDoVideo;
  /** Barras decorativas do cabeçalho. */
  protected readonly onda = [10, 22, 34, 18, 40, 28, 14, 36, 24, 12, 30, 20];

  protected readonly link = signal('');
  protected readonly analisando = signal(false);
  protected readonly erroLink = signal('');
  protected readonly linkValido = computed(() => ehLinkYoutube(this.link()));
  protected readonly linkInvalido = computed(() => {
    const texto = this.link().trim();
    return texto.length > 8 && !this.linkValido();
  });

  protected readonly carregando = signal(true);
  protected readonly erroLista = signal('');
  protected readonly analises = signal<ResumoAnaliseAcordes[]>([]);
  protected readonly cota = signal<{ usadas: number; limite: number } | null>(null);
  protected readonly busca = signal('');
  protected readonly filtro = signal<Filtro>('todas');

  protected readonly folhaAberta = signal(false);
  protected readonly linkDaFolha = signal('');

  protected readonly visiveis = computed(() => {
    const termo = this.busca().trim().toLowerCase();
    const filtro = this.filtro();
    return this.analises().filter(
      (a) =>
        (filtro === 'todas' || a.origem === filtro) &&
        (!termo || tituloDaAnalise(a).toLowerCase().includes(termo)),
    );
  });
  protected readonly cotaEsgotada = computed(() => {
    const c = this.cota();
    return !!c && c.usadas >= c.limite;
  });

  private recarga: Subscription | null = null;

  constructor() {
    // Vindo da tela de falha: abre o upload com o link do vídeo preenchido.
    const params = this.route.snapshot.queryParamMap;
    if (params.get('enviar') === '1') {
      this.abrirFolha(params.get('link') ?? '');
      void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    }
    this.carregar();
    this.destroyRef.onDestroy(() => this.recarga?.unsubscribe());
  }

  protected carregar(silencioso = false): void {
    if (!silencioso) {
      this.carregando.set(true);
      this.erroLista.set('');
    }
    this.acordes
      .listar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => {
          this.analises.set(resposta.data.conteudo);
          this.cota.set(resposta.data.cota);
          this.carregando.set(false);
          this.agendarRecarga();
        },
        error: (falha: unknown) => {
          this.carregando.set(false);
          if (!silencioso) this.erroLista.set(mensagemDoErro(falha, 'Não foi possível carregar suas análises.'));
        },
      });
  }

  /** Enquanto houver análise em processamento, a lista se atualiza sozinha. */
  private agendarRecarga(): void {
    this.recarga?.unsubscribe();
    if (!this.analises().some((a) => emAndamento(a.status))) return;
    this.recarga = timer(ATUALIZAR_LISTA_MS).subscribe(() => this.carregar(true));
  }

  protected aoDigitar(valor: string): void {
    this.link.set(valor);
    this.erroLink.set('');
  }

  protected analisar(): void {
    if (!this.linkValido() || this.analisando()) return;
    this.analisando.set(true);
    this.erroLink.set('');
    this.acordes
      .analisarYoutube(this.link().trim())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => void this.router.navigate(['/acordes', resposta.data.id]),
        error: (falha: unknown) => {
          this.analisando.set(false);
          this.erroLink.set(mensagemDoErro(falha, 'Não foi possível analisar este link. Tente novamente.'));
        },
      });
  }

  protected abrirFolha(link = ''): void {
    this.linkDaFolha.set(link);
    this.folhaAberta.set(true);
  }

  protected aoEnviar(analise: AnaliseAcordes): void {
    this.folhaAberta.set(false);
    void this.router.navigate(['/acordes', analise.id]);
  }

  protected remover(analise: ResumoAnaliseAcordes, evento: Event): void {
    evento.preventDefault();
    evento.stopPropagation();
    if (!confirm(`Remover "${tituloDaAnalise(analise)}" das suas análises?`)) return;
    const anteriores = this.analises();
    this.analises.set(anteriores.filter((a) => a.id !== analise.id));
    this.acordes
      .removerDoHistorico(analise.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: (falha: unknown) => {
          this.analises.set(anteriores);
          alert(mensagemDoErro(falha, 'Não foi possível remover a análise.'));
        },
      });
  }
}
