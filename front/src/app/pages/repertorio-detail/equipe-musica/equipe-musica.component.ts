import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MusicaRepertorio } from '../../../models';

interface PessoaDaMusica {
  id: number;
  nome: string;
  primeiroNome: string;
  /** 'Cantor' ou o instrumento. */
  papel: string;
  cantor: boolean;
}

/**
 * Equipe de uma música na escala, com quem a conduz em destaque (vermelho).
 * Quem pode editar a escala troca a condução ali mesmo: os cantores aparecem direto e
 * "Definir outro" mostra quem toca. Só conduz quem está escalado na música.
 */
@Component({
  selector: 'app-equipe-musica',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './equipe-musica.component.html',
  styleUrl: './equipe-musica.component.scss',
})
export class EquipeMusicaComponent {
  readonly musica = input.required<MusicaRepertorio>();
  readonly usuarioLogadoId = input<number | null>(null);
  readonly podeEditar = input(false);
  /** Enquanto a condução desta música está sendo gravada. */
  readonly salvando = input(false);

  /** `null` tira a condução. */
  readonly conducaoMudou = output<number | null>();

  protected readonly verOutros = signal(false);

  protected readonly conducaoId = computed(() => this.musica().conducao?.id ?? null);

  /** Cada pessoa uma vez, cantores primeiro. */
  private readonly pessoas = computed<PessoaDaMusica[]>(() => {
    const musica = this.musica();
    const vistos = new Set<number>();
    const pessoa = (id: number, nome: string, papel: string, cantor: boolean): PessoaDaMusica[] => {
      if (vistos.has(id)) return [];
      vistos.add(id);
      return [{ id, nome, primeiroNome: nome.split(' ')[0] || nome, papel, cantor }];
    };
    return [
      ...musica.cantores.flatMap((c) => pessoa(c.id, c.nome, 'Cantor', true)),
      ...musica.musicos.flatMap((m) => pessoa(m.id, m.nome, m.instrumento, false)),
    ];
  });

  /** Quem conduz vem primeiro na lista da equipe. */
  protected readonly equipe = computed(() => {
    const conducao = this.conducaoId();
    return [...this.pessoas()].sort((a, b) => Number(b.id === conducao) - Number(a.id === conducao));
  });

  protected readonly temCantores = computed(() => this.pessoas().some((p) => p.cantor));
  protected readonly temOutros = computed(() => this.pessoas().some((p) => !p.cantor));

  /** Sem cantores, ou com um músico conduzindo, a lista completa fica aberta. */
  protected readonly mostrarOutros = computed(
    () =>
      this.verOutros() ||
      !this.temCantores() ||
      this.pessoas().some((p) => !p.cantor && p.id === this.conducaoId()),
  );

  protected readonly opcoes = computed(() =>
    this.mostrarOutros() ? this.pessoas() : this.pessoas().filter((p) => p.cantor),
  );

  protected rotulo(pessoa: PessoaDaMusica): string {
    const papel = pessoa.cantor ? '' : ` (${pessoa.papel})`;
    return pessoa.id === this.conducaoId()
      ? `${pessoa.nome}${papel} conduz esta música. Toque para tirar.`
      : `Definir ${pessoa.nome}${papel} na condução`;
  }

  protected escolher(pessoa: PessoaDaMusica): void {
    if (this.salvando()) return;
    this.conducaoMudou.emit(pessoa.id === this.conducaoId() ? null : pessoa.id);
  }
}
