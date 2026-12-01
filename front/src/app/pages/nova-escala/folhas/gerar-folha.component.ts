import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConfigGeracao, ParametrosGeracaoInfo, TipoCulto } from '../../../models';
import { EscalaGeracaoService } from '../../../services/escala-geracao.service';
import { ParametrosGeracaoComponent } from '../geracao/parametros-geracao.component';
import { diaDaSemana, hojeIso, plural, proximasDatas, rotuloDataCurta } from '../nova-escala.dominio';
import { configDaSugestao, configInicial } from '../nova-escala.geracao';
import { NovaEscalaStore } from '../nova-escala.store';
import { FolhaComponent } from './folha.component';

/**
 * Folha "Gerar automaticamente": culto, data e parâmetros. Ao gerar, a escala sugerida abre na Revisão.
 * Aberta pela Revisão ("Ajustar parâmetros"), já vem com o culto, a data e os parâmetros da última geração.
 */
@Component({
  selector: 'app-ne-gerar-folha',
  imports: [FolhaComponent, ParametrosGeracaoComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gerar-folha.component.html',
  styleUrl: './gerar-folha.component.scss',
})
export class GerarFolhaComponent {
  protected readonly store = inject(NovaEscalaStore);
  private readonly api = inject(EscalaGeracaoService);

  protected readonly tipoCultoId = signal<number | null>(this.store.rascunho().tipoCultoId);
  protected readonly data = signal(this.store.rascunho().dataCulto);
  protected readonly info = signal<ParametrosGeracaoInfo | null>(null);
  protected readonly config = signal<ConfigGeracao | null>(null);
  protected readonly salvarPadrao = signal(false);
  protected readonly carregandoInfo = signal(false);
  protected readonly erroInfo = signal('');

  protected readonly hoje = hojeIso();
  protected readonly plural = plural;
  protected readonly rotuloDataCurta = rotuloDataCurta;

  protected readonly tipo = computed(() => this.store.tiposCulto().find((t) => t.id === this.tipoCultoId()) ?? null);
  protected readonly datasSugeridas = computed(() => proximasDatas(this.tipo()?.diasSemana ?? [], hojeIso(), 3));
  protected readonly outraData = computed(() => !!this.data() && !this.datasSugeridas().includes(this.data()));
  protected readonly rotuloOutraData = computed(() => {
    if (this.outraData()) return rotuloDataCurta(this.data());
    return this.datasSugeridas().length > 0 ? 'Outra data' : 'Escolher data';
  });
  protected readonly periodo = computed(() => this.config()?.periodoMeses ?? 3);
  protected readonly podeGerar = computed(
    () => !!this.tipo() && !!this.data() && !!this.config() && !this.store.gerando(),
  );

  private token = 0;

  constructor() {
    this.store.erroGeracao.set('');
    if (this.tipo()) this.carregarInfo();
  }

  protected escolherIgreja(igrejaId: number): void {
    if (this.store.rascunho().igrejaId === igrejaId) return;
    this.store.escolherIgreja(igrejaId);
    this.tipoCultoId.set(null);
    this.data.set('');
    this.info.set(null);
    this.config.set(null);
    this.token++;
  }

  /** Mantém a data se ela combina com o culto; senão sugere a próxima ocorrência. */
  protected escolherCulto(tipo: TipoCulto): void {
    this.tipoCultoId.set(tipo.id);
    const dias = tipo.diasSemana ?? [];
    const atual = this.data();
    const combina = !!atual && atual >= hojeIso() && (dias.length === 0 || dias.includes(diaDaSemana(atual)));
    if (!combina) this.data.set(proximasDatas(dias, hojeIso(), 1)[0] ?? '');
    this.carregarInfo();
  }

  protected escolherData(data: string): void {
    this.data.set(data);
  }

  protected escolherDataDoSeletor(evento: Event): void {
    const data = (evento.target as HTMLInputElement).value;
    if (data) this.data.set(data);
  }

  /** O seletor fica invisível sobre o chip: no desktop é preciso abri-lo ao clicar. */
  protected abrirSeletorDeData(evento: Event): void {
    try {
      (evento.target as HTMLInputElement).showPicker();
    } catch {
      // Navegador sem showPicker ou sem gesto do usuário: o campo continua utilizável.
    }
  }

  protected carregarInfo(): void {
    const igrejaId = this.store.rascunho().igrejaId;
    const tipo = this.tipo();
    if (!igrejaId || !tipo) return;
    const token = ++this.token;
    this.carregandoInfo.set(true);
    this.erroInfo.set('');
    this.info.set(null);
    this.config.set(null);
    this.api.getParametros(igrejaId, tipo.id).subscribe({
      next: (res) => {
        if (token !== this.token) return;
        const sugestao = this.store.sugestao();
        const mesmoCulto = this.store.rascunho().tipoCultoId === tipo.id;
        this.info.set(res.data);
        this.config.set(sugestao && mesmoCulto ? configDaSugestao(sugestao) : configInicial(res.data));
        this.salvarPadrao.set(false);
        this.carregandoInfo.set(false);
      },
      error: () => {
        if (token !== this.token) return;
        this.erroInfo.set('Não foi possível carregar os parâmetros deste culto.');
        this.carregandoInfo.set(false);
      },
    });
  }

  protected gerar(): void {
    const tipo = this.tipo();
    const config = this.config();
    if (!tipo || !config || !this.data() || this.store.gerando()) return;
    this.store.gerar(tipo, this.data(), config, this.salvarPadrao()).subscribe((ok) => {
      if (ok) this.store.fecharFolha();
    });
  }
}
