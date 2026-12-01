import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Repertorio, StatusRepertorio } from '../../../models';
import { OpcoesCopia, brParaIso, plural, rotuloDataCurta } from '../nova-escala.dominio';
import { NovaEscalaStore } from '../nova-escala.store';
import { FolhaComponent } from './folha.component';

type ChaveDaCopia = keyof OpcoesCopia;

const ITENS_DA_COPIA: { chave: ChaveDaCopia; rotulo: string; icone: string }[] = [
  { chave: 'equipe', rotulo: 'Equipe', icone: 'groups' },
  { chave: 'paleta', rotulo: 'Paleta de cores', icone: 'checkroom' },
  { chave: 'detalhes', rotulo: 'Culto, horários e observações', icone: 'event' },
  { chave: 'musicas', rotulo: 'Músicas', icone: 'library_music' },
];

const STATUS: Record<StatusRepertorio, { rotulo: string; selo: string }> = {
  aprovado: { rotulo: 'Aprovado', selo: 'ok' },
  aguardando_aprovacao: { rotulo: 'Aguardando aprovação', selo: 'aviso' },
  reprovado: { rotulo: 'Reprovado', selo: 'perigo' },
};

/** Folha "Copiar escala anterior": escolhe a escala e o que levar (equipe, paleta, detalhes, músicas). */
@Component({
  selector: 'app-ne-copiar-folha',
  imports: [FolhaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './copiar-folha.component.html',
  styleUrl: './copiar-folha.component.scss',
})
export class CopiarFolhaComponent {
  protected readonly store = inject(NovaEscalaStore);

  protected readonly itens = ITENS_DA_COPIA;
  protected readonly opcoes = signal<OpcoesCopia>({ equipe: true, paleta: true, detalhes: true, musicas: false });

  private readonly escolhidaId = signal<number | null>(null);

  protected readonly escalas = computed(() =>
    this.store.anteriores().map((escala) => ({
      id: escala.id,
      nome: escala.nome,
      detalhe: [
        escala.dataCulto ? rotuloDataCurta(brParaIso(escala.dataCulto)) : '',
        plural(escala.musicasIds.length, 'música', 'músicas'),
      ]
        .filter(Boolean)
        .join(' · '),
      status: STATUS[escala.status] ?? { rotulo: escala.status, selo: 'neutro' },
    })),
  );

  /** Sem escolha da pessoa, vale a escala mais recente. */
  protected readonly escolhida = computed<Repertorio | null>(() => {
    const anteriores = this.store.anteriores();
    return anteriores.find((escala) => escala.id === this.escolhidaId()) ?? anteriores[0] ?? null;
  });

  protected readonly podeCopiar = computed(() => !!this.escolhida() && Object.values(this.opcoes()).some(Boolean));

  protected readonly dica = computed(() => {
    const { detalhes, equipe } = this.opcoes();
    if (!this.podeCopiar()) return 'Marque ao menos uma opção para copiar.';
    const data = detalhes
      ? 'A data vem com a próxima ocorrência do culto.'
      : 'Você escolhe o culto e a data no próximo passo.';
    return equipe ? `${data} Quem estiver indisponível aparece na revisão.` : data;
  });

  protected escolher(id: number): void {
    this.escolhidaId.set(id);
  }

  protected alternar(chave: ChaveDaCopia): void {
    this.opcoes.update((opcoes) => ({ ...opcoes, [chave]: !opcoes[chave] }));
  }

  protected copiar(): void {
    const origem = this.escolhida();
    if (!origem || !this.podeCopiar()) return;
    this.store.copiarDe(origem, { ...this.opcoes() });
    this.store.fecharFolha();
  }
}
