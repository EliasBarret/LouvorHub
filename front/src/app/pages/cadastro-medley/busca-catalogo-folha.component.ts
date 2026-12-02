import { ChangeDetectionStrategy, Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, debounceTime, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import { CatalogoService } from '../../services/catalogo.service';
import { MusicaService } from '../../services/musica.service';
import { ApiResponse, FaixaExterna, Musica, ResultadoCatalogo } from '../../models';
import { FolhaComponent } from '../nova-escala/folhas/folha.component';
import { CapaMusicaComponent } from '../biblioteca/capa-musica.component';
import { formatarDuracao, mensagemDeErro, musicaExistente } from '../biblioteca/biblioteca.util';

/**
 * Busca no catálogo gospel dentro do montador de medley. A faixa escolhida entra na biblioteca
 * com os dados do Deezer e volta pronta para virar parte do medley.
 */
@Component({
  selector: 'app-busca-catalogo-folha',
  imports: [FolhaComponent, CapaMusicaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-ne-folha titulo="Buscar no catálogo gospel" (fechar)="fechar.emit()">
      <div class="ne-busca">
        <span class="material-icons-outlined" aria-hidden="true">search</span>
        <input
          #campo
          type="search"
          placeholder="Título ou artista"
          aria-label="Buscar no catálogo gospel"
          autocomplete="off"
          enterkeyhint="search"
          (input)="busca$.next(campo.value)"
        />
      </div>
      <p class="ne-dica">A música escolhida entra na biblioteca e já vira uma parte do medley.</p>

      @if (erro()) {
        <div class="ne-aviso-linha erro" role="alert">
          <span class="material-icons-outlined sm" aria-hidden="true">error_outline</span>{{ erro() }}
        </div>
      }

      @if (buscando()) {
        <p class="ne-vazio" role="status">Buscando…</p>
      }
      @if (!buscando() && resultado(); as r) {
        @if (r.indisponivel) {
          <p class="ne-vazio">O catálogo está fora do ar agora. Cadastre a música manualmente e volte ao medley.</p>
        } @else if (r.biblioteca.length === 0 && r.externas.length === 0) {
          <p class="ne-vazio">
            Nenhuma música gospel encontrada.
            @if (r.ocultas > 0) {
              {{ r.ocultas }} resultado(s) ocultos por não serem do meio gospel.
            }
          </p>
        }
        @if (r.biblioteca.length > 0) {
          <h3 class="ne-secao">Na sua biblioteca</h3>
          <div class="ne-card ne-lista">
            @for (musica of r.biblioteca; track musica.id) {
              <button type="button" class="ne-linha" [disabled]="!!adicionando()" (click)="escolhida.emit(musica)">
                <app-capa-musica [titulo]="musica.titulo" [url]="musica.capaUrl" />
                <span class="ne-linha-txt">
                  <b class="quebra">{{ musica.titulo }}</b>
                  <small class="quebra">{{ musica.artista }}</small>
                </span>
                <span class="material-icons-outlined" aria-hidden="true">add_circle_outline</span>
              </button>
            }
          </div>
        }
        @if (r.externas.length > 0) {
          <h3 class="ne-secao">Catálogo gospel</h3>
          <div class="ne-card ne-lista">
            @for (faixa of r.externas; track faixa.externoId) {
              <button type="button" class="ne-linha" [disabled]="!!adicionando()" (click)="adicionar(faixa)">
                <app-capa-musica [titulo]="faixa.titulo" [url]="faixa.capaUrl" />
                <span class="ne-linha-txt">
                  <b class="quebra">{{ faixa.tituloCompleto || faixa.titulo }}</b>
                  <small class="quebra">{{ faixa.artista }} · {{ duracao(faixa.duracaoSeg) }}</small>
                </span>
                <span class="material-icons-outlined" [class.bm-girando]="adicionando() === faixa.externoId" aria-hidden="true">
                  {{ adicionando() === faixa.externoId ? 'autorenew' : 'add_circle_outline' }}
                </span>
              </button>
            }
          </div>
        }
      }
    </app-ne-folha>
  `,
})
export class BuscaCatalogoFolhaComponent {
  private readonly catalogo = inject(CatalogoService);
  private readonly musicaService = inject(MusicaService);

  readonly escolhida = output<Musica>();
  readonly fechar = output<void>();

  protected readonly busca$ = new Subject<string>();
  protected readonly buscando = signal(false);
  protected readonly resultado = signal<ResultadoCatalogo | null>(null);
  protected readonly erro = signal('');
  protected readonly adicionando = signal<string | null>(null);
  protected readonly duracao = formatarDuracao;

  constructor() {
    this.busca$
      .pipe(
        map((t) => t.trim()),
        debounceTime(400),
        distinctUntilChanged(),
        tap(() => this.erro.set('')),
        switchMap((t) => {
          if (t.length < 2) {
            this.buscando.set(false);
            return of(null);
          }
          this.buscando.set(true);
          return this.catalogo.buscar(t).pipe(
            map((res) => res.data),
            catchError((erro: unknown) => {
              this.erro.set(mensagemDeErro(erro, 'Não foi possível buscar agora.'));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((resultado) => {
        this.buscando.set(false);
        this.resultado.set(resultado ? { ...resultado, biblioteca: resultado.biblioteca.filter((m) => m.formato !== 'medley') } : null);
      });
  }

  protected adicionar(faixa: FaixaExterna): void {
    if (this.adicionando()) return;
    this.adicionando.set(faixa.externoId);
    this.erro.set('');

    const pedido$: Observable<ApiResponse<Musica>> =
      faixa.jaNaBiblioteca && faixa.musicaId
        ? this.musicaService.getMusicaById(faixa.musicaId)
        : this.musicaService
            .createMusica({
              titulo: faixa.titulo,
              artista: faixa.artista,
              observacoes: '',
              origem: 'deezer',
              externoId: faixa.externoId,
              ...(faixa.capaUrl ? { capaUrl: faixa.capaUrl } : {}),
              ...(faixa.duracaoSeg ? { duracaoSeg: faixa.duracaoSeg } : {}),
              versoes: [
                {
                  nome: faixa.versaoSugerida || 'Original',
                  principal: true,
                  tom: '',
                  tomFeminino: '',
                  ...(faixa.duracaoSeg ? { duracaoSeg: faixa.duracaoSeg } : {}),
                  tipos: [],
                  linkYoutube: '',
                  linkSpotify: '',
                  linkCifra: '',
                  referencias: faixa.link ? [{ descricao: 'Deezer', url: faixa.link }] : [],
                  observacoes: '',
                },
              ],
            })
            .pipe(
              catchError((erro: unknown) => {
                // Alguém já cadastrou a mesma faixa: usa a música que existe.
                const existente = musicaExistente(erro);
                if (existente) return this.musicaService.getMusicaById(existente);
                throw erro;
              }),
            );

    pedido$.subscribe({
      next: (res) => {
        this.adicionando.set(null);
        this.escolhida.emit(res.data);
      },
      error: (erro: unknown) => {
        this.adicionando.set(null);
        this.erro.set(mensagemDeErro(erro, 'Não foi possível adicionar a música.'));
      },
    });
  }
}
