import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import { CatalogoService } from '../../services/catalogo.service';
import { AuthService } from '../../services/auth.service';
import { FaixaExterna, Musica, ResultadoCatalogo } from '../../models';
import { CapaMusicaComponent } from '../biblioteca/capa-musica.component';
import { formatarDuracao, mensagemDeErro, tomDaMusica } from '../biblioteca/biblioteca.util';

const MIN_LETRAS = 2;

type EstadoBusca =
  | { tipo: 'ocioso' }
  | { tipo: 'buscando' }
  | { tipo: 'erro'; mensagem: string }
  | { tipo: 'pronto'; resultado: ResultadoCatalogo };

/** Hub "Adicionar música": busca no catálogo gospel e atalhos para medley, cadastro manual e planilha. */
@Component({
  selector: 'app-adicionar-musica',
  imports: [RouterLink, CapaMusicaComponent],
  templateUrl: './adicionar-musica.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdicionarMusicaComponent {
  private readonly catalogo = inject(CatalogoService);
  private readonly router = inject(Router);

  protected readonly ehAdm = inject(AuthService).getUsuarioLogado()?.perfil === 'ADM';
  protected readonly formatarDuracao = formatarDuracao;
  protected readonly tomDaMusica = tomDaMusica;

  protected readonly termo = signal('');
  protected readonly estado = signal<EstadoBusca>({ tipo: 'ocioso' });
  protected readonly sugestoes = signal<FaixaExterna[] | null>(null);
  protected readonly bloquear = signal<FaixaExterna | null>(null);
  protected readonly bloqueando = signal(false);
  protected readonly avisoBloqueio = signal('');

  protected readonly termoCurto = computed(() => {
    const t = this.termo().trim();
    return t.length > 0 && t.length < MIN_LETRAS;
  });
  protected readonly comBusca = computed(() => this.termo().trim().length >= MIN_LETRAS);
  protected readonly resultado = computed(() => {
    const estado = this.estado();
    return estado.tipo === 'pronto' ? estado.resultado : null;
  });
  protected readonly mensagemErro = computed(() => {
    const estado = this.estado();
    return estado.tipo === 'erro' ? estado.mensagem : '';
  });
  protected readonly nadaEncontrado = computed(() => {
    const r = this.resultado();
    return !!r && !r.indisponivel && r.biblioteca.length === 0 && r.externas.length === 0;
  });

  private readonly busca$ = new Subject<string>();

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.busca$
      .pipe(
        map((t) => t.trim()),
        debounceTime(400),
        distinctUntilChanged(),
        tap((t) => this.estado.set(t.length >= MIN_LETRAS ? { tipo: 'buscando' } : { tipo: 'ocioso' })),
        switchMap((t) =>
          t.length < MIN_LETRAS
            ? of(null)
            : this.catalogo.buscar(t).pipe(
                map((res) => ({ tipo: 'pronto', resultado: res.data }) as EstadoBusca),
                catchError((erro: unknown) => of({ tipo: 'erro', mensagem: this.mensagemBusca(erro) } as EstadoBusca)),
              ),
        ),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((estado) => {
        if (estado) this.estado.set(estado);
      });

    this.catalogo
      .sugestoes()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe({
        next: (res) => this.sugestoes.set(res.data),
        error: () => this.sugestoes.set([]),
      });
  }

  protected digitar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.termo.set(valor);
    this.busca$.next(valor);
  }

  protected limpar(): void {
    this.termo.set('');
    this.busca$.next('');
  }

  protected tentarNovamente(): void {
    const termo = this.termo().trim();
    if (termo.length < MIN_LETRAS) return;
    this.estado.set({ tipo: 'buscando' });
    this.catalogo.buscar(termo).subscribe({
      next: (res) => this.estado.set({ tipo: 'pronto', resultado: res.data }),
      error: (erro: unknown) => this.estado.set({ tipo: 'erro', mensagem: this.mensagemBusca(erro) }),
    });
  }

  protected escolher(faixa: FaixaExterna): void {
    if (faixa.jaNaBiblioteca && faixa.musicaId) {
      this.router.navigate(['/musicas', faixa.musicaId, 'editar']);
      return;
    }
    this.router.navigate(['/musicas/nova'], { queryParams: { deezerId: faixa.externoId } });
  }

  protected abrirMusica(musica: Musica): void {
    this.router.navigate(['/musicas', musica.id, 'editar']);
  }

  protected cadastrarManual(): void {
    const titulo = this.termo().trim();
    this.router.navigate(['/musicas/nova'], { queryParams: titulo ? { titulo } : {} });
  }

  protected pedirBloqueio(faixa: FaixaExterna, evento: Event): void {
    evento.stopPropagation();
    this.avisoBloqueio.set('');
    this.bloquear.set(faixa);
  }

  protected confirmarBloqueio(): void {
    const faixa = this.bloquear();
    if (!faixa || this.bloqueando()) return;
    this.bloqueando.set(true);
    this.catalogo.bloquear(faixa.artistaId, faixa.artista).subscribe({
      next: () => {
        const semArtista = (lista: FaixaExterna[]) => lista.filter((f) => f.artistaId !== faixa.artistaId);
        const r = this.resultado();
        if (r) this.estado.set({ tipo: 'pronto', resultado: { ...r, externas: semArtista(r.externas) } });
        this.sugestoes.update((lista) => (lista ? semArtista(lista) : lista));
        this.avisoBloqueio.set(`${faixa.artista} foi bloqueado e não aparece mais na busca.`);
        this.bloqueando.set(false);
        this.bloquear.set(null);
      },
      error: (erro: unknown) => {
        this.avisoBloqueio.set(mensagemDeErro(erro, 'Não foi possível bloquear o artista.'));
        this.bloqueando.set(false);
        this.bloquear.set(null);
      },
    });
  }

  private mensagemBusca(erro: unknown): string {
    if (erro instanceof HttpErrorResponse && erro.status === 429) {
      return 'Muitas buscas seguidas. Espere alguns segundos e tente de novo.';
    }
    return mensagemDeErro(erro, 'Não foi possível buscar agora.');
  }
}
