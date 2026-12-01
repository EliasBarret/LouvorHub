import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { PaletaCoresItem } from '../../../models';
import { nomeDaCor, normalizarPaleta } from '../nova-escala.dominio';
import { CORES_PALETA } from '../nova-escala.models';
import { NovaEscalaStore } from '../nova-escala.store';
import { FolhaComponent } from './folha.component';

export const LIMITE_VESTIMENTAS = 10;
export const LIMITE_CORES = 8;
export const LIMITE_DESCRICAO = 60;

const PONTOS_NO_ATALHO = 5;
const COR_INICIAL_DO_SELETOR = '#000000';
const COR_VALIDA = /^#[0-9A-F]{6}$/;

/** Cópia de trabalho: o `id` mantém cada cartão estável enquanto a pessoa digita. */
interface Vestimenta extends PaletaCoresItem {
  id: number;
}

/** Folha "Paleta de cores": vestimentas com uma ou mais cores. */
@Component({
  selector: 'app-ne-paleta-folha',
  imports: [FolhaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './paleta-folha.component.html',
  styleUrl: './paleta-folha.component.scss',
})
export class PaletaFolhaComponent {
  protected readonly store = inject(NovaEscalaStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly limiteVestimentas = LIMITE_VESTIMENTAS;
  protected readonly limiteCores = LIMITE_CORES;
  protected readonly limiteDescricao = LIMITE_DESCRICAO;
  protected readonly coresProntas = CORES_PALETA;
  protected readonly nomeDaCor = nomeDaCor;

  private proximoId = 0;
  private readonly original = this.assinatura(this.store.rascunho().paleta);

  protected readonly itens = signal<Vestimenta[]>(
    normalizarPaleta(this.store.rascunho().paleta).map((item) => this.novaVestimenta(item)),
  );
  /** Vestimenta cuja grade de cores está aberta. */
  protected readonly gradeAberta = signal<number | null>(null);
  protected readonly confirmandoDescarte = signal(false);

  protected readonly alterada = computed(() => this.assinatura(this.itens()) !== this.original);

  protected readonly ultimaPaleta = computed(() => {
    const escala = this.store.anteriores().find((anterior) => anterior.paletaCores?.length);
    return escala?.paletaCores ? normalizarPaleta(escala.paletaCores) : null;
  });

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected pontosDa(paleta: PaletaCoresItem[]): string[] {
    return paleta.flatMap((item) => item.cores).slice(0, PONTOS_NO_ATALHO);
  }

  protected nomesDasCores(cores: string[]): string {
    return cores.map((cor) => nomeDaCor(cor)).join(', ');
  }

  protected adicionarVestimenta(): void {
    if (this.itens().length >= LIMITE_VESTIMENTAS) return;
    const nova = this.novaVestimenta({ descricao: '', cores: [] });
    this.itens.update((lista) => [...lista, nova]);
    this.gradeAberta.set(nova.id);
    // O cartão novo nasce no fim da lista, talvez abaixo da dobra da folha.
    afterNextRender(
      () => this.host.nativeElement.querySelector(`[data-vestimenta="${nova.id}"]`)?.scrollIntoView({ block: 'nearest' }),
      { injector: this.injector },
    );
  }

  protected removerVestimenta(id: number): void {
    this.itens.update((lista) => lista.filter((item) => item.id !== id));
    if (this.gradeAberta() === id) this.gradeAberta.set(null);
  }

  protected definirDescricao(id: number, descricao: string): void {
    this.alterar(id, (item) => ({ ...item, descricao: descricao.slice(0, LIMITE_DESCRICAO) }));
  }

  protected alternarGrade(id: number): void {
    this.gradeAberta.set(this.gradeAberta() === id ? null : id);
  }

  /** Tocar numa cor da grade a coloca na vestimenta; tocar de novo a tira. */
  protected alternarCor(id: number, cor: string): void {
    this.alterar(id, (item) => {
      if (item.cores.includes(cor)) return { ...item, cores: item.cores.filter((c) => c !== cor) };
      return item.cores.length < LIMITE_CORES ? { ...item, cores: [...item.cores, cor] } : item;
    });
  }

  protected removerCor(id: number, cor: string): void {
    this.alterar(id, (item) => ({ ...item, cores: item.cores.filter((c) => c !== cor) }));
  }

  protected adicionarCorLivre(id: number, evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const cor = campo.value.toUpperCase();
    campo.value = COR_INICIAL_DO_SELETOR;
    if (!COR_VALIDA.test(cor)) return;
    this.alterar(id, (item) =>
      item.cores.includes(cor) || item.cores.length >= LIMITE_CORES ? item : { ...item, cores: [...item.cores, cor] },
    );
  }

  protected usarUltimaPaleta(): void {
    const paleta = this.ultimaPaleta();
    if (!paleta) return;
    this.itens.set(paleta.map((item) => this.novaVestimenta(item)));
    this.gradeAberta.set(null);
  }

  protected limpar(): void {
    this.itens.set([]);
    this.gradeAberta.set(null);
  }

  protected concluir(): void {
    this.store.definirPaleta(normalizarPaleta(this.itens()));
    this.store.fecharFolha();
  }

  /** Fechar sem concluir descarta a edição; com alterações, confirma antes de perder o trabalho. */
  protected pedirParaFechar(): void {
    if (this.confirmandoDescarte()) {
      this.confirmandoDescarte.set(false);
    } else if (this.alterada()) {
      this.confirmandoDescarte.set(true);
    } else {
      this.store.fecharFolha();
    }
  }

  private novaVestimenta(item: PaletaCoresItem): Vestimenta {
    return { id: ++this.proximoId, descricao: item.descricao, cores: [...item.cores] };
  }

  private alterar(id: number, mudanca: (item: Vestimenta) => Vestimenta): void {
    this.itens.update((lista) => lista.map((item) => (item.id === id ? mudanca(item) : item)));
  }

  private assinatura(paleta: PaletaCoresItem[]): string {
    return JSON.stringify(normalizarPaleta(paleta));
  }
}
