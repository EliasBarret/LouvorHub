import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { Musica } from '../../models';
import { CapaMusicaComponent } from '../biblioteca/capa-musica.component';
import { normalizar, tomDaMusica, TRECHOS, Trecho } from '../biblioteca/biblioteca.util';
import { BuscaCatalogoFolhaComponent } from './busca-catalogo-folha.component';
import {
  adicionarParte,
  atualizarParte,
  moverParte,
  ParteMedley,
  removerParte,
  sequenciaDeTons,
  temMudancaDeTom,
  tomPadraoDaParte,
} from './cadastro-medley.dominio';

/** Monta a ordem das partes do medley (sem limite; a mesma música pode voltar). */
@Component({
  selector: 'app-montador-medley',
  imports: [CapaMusicaComponent, BuscaCatalogoFolhaComponent],
  templateUrl: './montador-medley.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MontadorMedleyComponent {
  readonly partes = model.required<ParteMedley[]>();
  /** Músicas (não medleys) que podem virar parte. */
  readonly biblioteca = model.required<Musica[]>();
  readonly carregando = input(false);
  readonly tons = input<string[]>([]);

  protected readonly trechos = TRECHOS;
  protected readonly tomPadrao = tomPadraoDaParte;
  protected readonly tomDaMusica = tomDaMusica;

  protected readonly filtro = signal('');
  protected readonly buscandoFora = signal(false);
  protected readonly anuncio = signal('');

  protected readonly sequencia = computed(() => sequenciaDeTons(this.partes()));
  protected readonly mudaDeTom = computed(() => temMudancaDeTom(this.sequencia()));

  private readonly vezesNoMedley = computed(() => {
    const vezes = new Map<number, number>();
    for (const parte of this.partes()) vezes.set(parte.musicaId, (vezes.get(parte.musicaId) ?? 0) + 1);
    return vezes;
  });

  protected readonly opcoes = computed(() => {
    const termo = normalizar(this.filtro());
    const vezes = this.vezesNoMedley();
    return this.biblioteca()
      .filter((m) => m.formato !== 'medley' && (!termo || normalizar(`${m.titulo} ${m.artista}`).includes(termo)))
      .map((musica) => ({ musica, vezes: vezes.get(musica.id) ?? 0, tom: tomDaMusica(musica) }));
  });

  protected digitarFiltro(evento: Event): void {
    this.filtro.set((evento.target as HTMLInputElement).value);
  }

  protected adicionar(musica: Musica): void {
    this.partes.update((partes) => adicionarParte(partes, musica));
    const total = this.partes().length;
    this.anuncio.set(`${musica.titulo} entrou como parte ${total}.`);
  }

  protected adicionarDeFora(musica: Musica): void {
    this.buscandoFora.set(false);
    if (!this.biblioteca().some((m) => m.id === musica.id)) {
      this.biblioteca.update((lista) =>
        [...lista, musica].sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt', { sensitivity: 'base' })),
      );
    }
    this.adicionar(musica);
  }

  protected mover(indice: number, delta: -1 | 1): void {
    this.partes.update((partes) => moverParte(partes, indice, delta));
    this.anuncio.set(`Parte movida para a posição ${indice + delta + 1}.`);
  }

  protected remover(indice: number): void {
    const parte = this.partes()[indice];
    this.partes.update((partes) => removerParte(partes, indice));
    this.anuncio.set(`${parte?.titulo ?? 'Parte'} saiu do medley.`);
  }

  protected definirVersao(indice: number, evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement).value);
    this.partes.update((partes) => atualizarParte(partes, indice, { versaoId: valor || null }));
  }

  protected definirTom(indice: number, evento: Event): void {
    this.partes.update((partes) => atualizarParte(partes, indice, { tom: (evento.target as HTMLSelectElement).value }));
  }

  protected definirTrecho(indice: number, evento: Event): void {
    const trecho = (evento.target as HTMLSelectElement).value as Trecho;
    this.partes.update((partes) => atualizarParte(partes, indice, { trecho }));
  }

  protected versaoSelecionada(parte: ParteMedley): number | null {
    return parte.versaoId ?? parte.versoes.find((v) => v.principal)?.id ?? parte.versoes[0]?.id ?? null;
  }
}
