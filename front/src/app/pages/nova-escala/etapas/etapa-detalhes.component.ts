import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { resumoPaleta, rotuloDataCurta } from '../nova-escala.dominio';
import { NovaEscalaStore } from '../nova-escala.store';

const LIMITE_OBSERVACOES = 500;
const LIMITE_NOME_E_LOCAL = 100;
const PONTOS_NA_LINHA = 5;

/** Etapa 1 — Detalhes: culto, data, horários, paleta, observações e pedido de presença. */
@Component({
  selector: 'app-ne-etapa-detalhes',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './etapa-detalhes.component.html',
  styleUrl: './etapa-detalhes.component.scss',
})
export class EtapaDetalhesComponent {
  protected readonly store = inject(NovaEscalaStore);

  protected readonly limiteObservacoes = LIMITE_OBSERVACOES;
  protected readonly limiteNomeELocal = LIMITE_NOME_E_LOCAL;
  protected readonly rotuloDataCurta = rotuloDataCurta;

  /** Com uma igreja só ela entra sozinha; só há o que escolher com várias (ou numa escala sem igreja). */
  protected readonly mostrarChipsDeIgreja = computed(() => {
    const total = this.store.igrejas().length;
    return total > 1 || (total === 1 && this.store.rascunho().igrejaId === null);
  });

  protected readonly semIgrejaEscolhida = computed(
    () => this.store.igrejas().length > 0 && this.store.rascunho().igrejaId === null,
  );

  protected readonly igrejaDoRascunho = computed(() => {
    const igrejas = this.store.igrejas();
    const { igrejaId } = this.store.rascunho();
    return igrejas.find((igreja) => igreja.id === igrejaId) ?? (igrejas.length === 1 ? igrejas[0] : null);
  });

  /** Nome do culto de uma escala antiga que já não existe em Tipos de Culto. */
  protected readonly cultoAvulso = computed(() => {
    const { tipoCultoId, tipoCultoNome } = this.store.rascunho();
    return tipoCultoId === null ? tipoCultoNome : '';
  });

  protected readonly semDiasCadastrados = computed(() => {
    const tipo = this.store.tipoCulto();
    return !!tipo && !tipo.diasSemana?.length;
  });

  protected readonly outraData = computed(() => {
    const { dataCulto } = this.store.rascunho();
    return !!dataCulto && !this.store.datasSugeridas().includes(dataCulto);
  });

  protected readonly rotuloOutraData = computed(() => {
    if (this.outraData()) return rotuloDataCurta(this.store.rascunho().dataCulto);
    return this.store.datasSugeridas().length > 0 ? 'Outra data' : 'Escolher data';
  });

  protected readonly avisos = computed(() => this.store.alertas().filter((alerta) => alerta.etapa === 0));

  protected readonly resumoDaPaleta = computed(() => resumoPaleta(this.store.rascunho().paleta));

  protected readonly pontosDaPaleta = computed(() =>
    this.store
      .rascunho()
      .paleta.flatMap((item) => item.cores)
      .slice(0, PONTOS_NA_LINHA),
  );

  protected readonly placeholderDoNome = computed(
    () => this.store.tipoCulto()?.nome || this.store.rascunho().tipoCultoNome || 'Usa o nome do culto',
  );

  /** Abre sozinho se já há nome ou local; depois que a pessoa mexe, vale a escolha dela. */
  private readonly escolhaMaisOpcoes = signal<boolean | null>(null);
  protected readonly maisOpcoesAberto = computed(() => {
    const { nome, localCulto } = this.store.rascunho();
    return this.escolhaMaisOpcoes() ?? !!(nome.trim() || localCulto.trim());
  });

  protected alternarMaisOpcoes(): void {
    this.escolhaMaisOpcoes.set(!this.maisOpcoesAberto());
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected digitarTexto(campo: 'nome' | 'localCulto', evento: Event): void {
    this.escolhaMaisOpcoes.set(true);
    this.store.definirCampo(campo, this.valorDe(evento));
  }

  protected digitarObservacoes(evento: Event): void {
    this.store.definirCampo('aviso', this.valorDe(evento).slice(0, LIMITE_OBSERVACOES));
  }

  /** O seletor fica invisível sobre o chip: no desktop é preciso abri-lo ao clicar. */
  protected abrirSeletorDeData(evento: Event): void {
    try {
      (evento.target as HTMLInputElement).showPicker();
    } catch {
      // Navegador sem showPicker ou sem gesto do usuário: o campo continua utilizável.
    }
  }

  protected escolherDataDoSeletor(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    if (campo.value) this.store.escolherData(campo.value);
    else campo.value = this.store.rascunho().dataCulto;
  }
}
