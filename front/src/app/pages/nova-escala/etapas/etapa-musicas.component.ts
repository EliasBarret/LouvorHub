import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
} from '@angular/core';
import { hojeIso, versaoEmUso } from '../nova-escala.dominio';
import { MOMENTOS, MusicaDoRascunho, VersaoDoRascunho } from '../nova-escala.models';
import { NovaEscalaStore } from '../nova-escala.store';
import { SeloUso, selosDeUso } from './uso-musica';

const MOMENTOS_DA_LISTA: readonly string[] = MOMENTOS;

interface ItemMusica {
  musica: MusicaDoRascunho;
  /** Posição na lista inteira (0, 1, 2…), não no bloco. */
  indice: number;
  ordem: number;
  ultima: boolean;
  selos: SeloUso[];
  /** Versão em uso (só quando a música tem mais de uma). */
  versao?: VersaoDoRascunho;
  /** Momentos da lista, mais o da música quando é personalizado (escalas antigas). */
  momentos: readonly string[];
}

interface BlocoDaLista {
  chave: number;
  nome: string;
  descricao?: string;
  itens: ItemMusica[];
}

/** Etapa 2 — Músicas: lista na ordem do culto, com momento e tom de cada uma. */
@Component({
  selector: 'app-ne-etapa-musicas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './etapa-musicas.component.html',
  styleUrl: './etapa-musicas.component.scss',
})
export class EtapaMusicasComponent {
  protected readonly store = inject(NovaEscalaStore);
  private readonly raiz = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly total = computed(() => this.store.rascunho().musicas.length);

  /** "A", "A e B", "A, B e C" */
  protected readonly trazidas = computed(() => {
    const titulos = this.store.voltaDaBiblioteca()?.titulos ?? [];
    return titulos.length < 2 ? titulos.join('') : `${titulos.slice(0, -1).join(', ')} e ${titulos[titulos.length - 1]}`;
  });

  constructor() {
    // O aviso da volta da biblioteca vale só até sair desta etapa.
    inject(DestroyRef).onDestroy(() => this.store.voltaDaBiblioteca.set(null));
  }

  protected readonly blocos = computed<BlocoDaLista[]>(() => {
    const rascunho = this.store.rascunho();
    const uso = this.store.uso();
    const dataEscala = rascunho.dataCulto || hojeIso();
    const ultimo = rascunho.musicas.length - 1;
    let indice = 0;

    return this.store.blocos().map((bloco) => ({
      chave: bloco.musicas[0].musicaId,
      nome: bloco.nome,
      descricao: bloco.descricao,
      itens: bloco.musicas.map((musica): ItemMusica => {
        const atual = indice++;
        return {
          musica,
          indice: atual,
          ordem: atual + 1,
          ultima: atual === ultimo,
          // Sem histórico nenhum carregado não dá para afirmar que a música nunca foi tocada.
          selos: uso.size > 0 ? selosDeUso(uso.get(musica.musicaId), dataEscala) : [],
          versao: versaoEmUso(musica),
          momentos: MOMENTOS_DA_LISTA.includes(musica.momento) ? MOMENTOS_DA_LISTA : [...MOMENTOS_DA_LISTA, musica.momento],
        };
      }),
    }));
  });

  protected adicionar(): void {
    this.store.abrirFolha({ tipo: 'musicas' });
  }

  protected mover(item: ItemMusica, delta: -1 | 1): void {
    const id = item.musica.musicaId;
    this.store.moverMusica(item.indice, delta);
    this.focarDepois(this.controle(id, delta === -1 ? 'subir' : 'descer'), this.controle(id, delta === -1 ? 'descer' : 'subir'));
  }

  protected remover(item: ItemMusica): void {
    this.store.removerMusica(item.musica.musicaId);
    this.focarDepois('[data-controle="adicionar"]');
  }

  protected alterarMomento(item: ItemMusica, evento: Event): void {
    this.store.definirMomento(item.musica.musicaId, (evento.target as HTMLSelectElement).value);
    this.focarDepois(this.controle(item.musica.musicaId, 'momento'));
  }

  protected alterarTom(item: ItemMusica, evento: Event): void {
    this.store.definirTom(item.musica.musicaId, (evento.target as HTMLInputElement).value);
  }

  protected alterarVersao(item: ItemMusica, versaoId: number): void {
    this.store.definirVersao(item.musica.musicaId, versaoId);
  }

  private controle(musicaId: number, nome: 'subir' | 'descer' | 'momento'): string {
    return `[data-musica="${musicaId}"][data-controle="${nome}"]`;
  }

  /** Mover, trocar de momento ou remover refaz a lista e solta o foco; devolve ao primeiro controle que existir. */
  private focarDepois(...seletores: string[]): void {
    afterNextRender(
      () => {
        for (const seletor of seletores) {
          const alvo = this.raiz.nativeElement.querySelector<HTMLElement>(`${seletor}:not(:disabled)`);
          if (alvo) {
            alvo.focus();
            return;
          }
        }
      },
      { injector: this.injector },
    );
  }
}
