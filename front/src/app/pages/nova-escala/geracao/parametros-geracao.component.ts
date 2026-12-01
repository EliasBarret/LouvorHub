import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { ConfigGeracao, EstrategiaEquipe, EstrategiaMusicas, ParametrosGeracaoInfo } from '../../../models';
import { iconeDaFuncao } from '../../../utils/funcoes';
import { plural, rotuloDataCurta } from '../nova-escala.dominio';
import { MOMENTOS } from '../nova-escala.models';
import { ESTRATEGIAS_EQUIPE, ESTRATEGIAS_MUSICAS } from './estrategias';

const MAXIMO_POR_FUNCAO = 6;
const MAXIMO_POR_MOMENTO = 6;

/** Parâmetros da geração automática (equipe, músicas, intervalo e período). Usado na escala e no mês. */
@Component({
  selector: 'app-ne-parametros-geracao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './parametros-geracao.component.html',
  styleUrl: './parametros-geracao.component.scss',
})
export class ParametrosGeracaoComponent {
  readonly info = input.required<ParametrosGeracaoInfo>();
  readonly valor = model.required<ConfigGeracao>();
  readonly salvarPadrao = model(false);
  readonly mostrarSalvarPadrao = input(true);

  protected readonly estrategiasEquipe = ESTRATEGIAS_EQUIPE;
  protected readonly estrategiasMusicas = ESTRATEGIAS_MUSICAS;
  protected readonly periodos = [1, 3, 6, 12];
  protected readonly iconeDaFuncao = iconeDaFuncao;
  protected readonly plural = plural;
  protected readonly rotuloDataCurta = rotuloDataCurta;
  protected readonly equipeAberta = signal(true);
  protected readonly musicasAberta = signal(false);

  protected readonly totalVagas = computed(() => Object.values(this.valor().vagas).reduce((soma, n) => soma + n, 0));
  protected readonly totalMusicas = computed(() => Object.values(this.valor().momentos).reduce((soma, n) => soma + n, 0));
  protected readonly dicaEquipe = computed(
    () => ESTRATEGIAS_EQUIPE.find((e) => e.valor === this.valor().estrategiaEquipe)?.dica ?? '',
  );
  protected readonly dicaMusicas = computed(
    () => ESTRATEGIAS_MUSICAS.find((e) => e.valor === this.valor().estrategiaMusicas)?.dica ?? '',
  );
  protected readonly rotuloEquipe = computed(
    () => ESTRATEGIAS_EQUIPE.find((e) => e.valor === this.valor().estrategiaEquipe)?.rotulo ?? '',
  );
  protected readonly rotuloMusicas = computed(
    () => ESTRATEGIAS_MUSICAS.find((e) => e.valor === this.valor().estrategiaMusicas)?.rotulo ?? '',
  );

  /** Funções que a igreja tem, mais as que já estão nas vagas (modelo da última escala). */
  protected readonly funcoes = computed(() => {
    const doInfo = this.info().funcoesDisponiveis;
    const extras = Object.keys(this.valor().vagas)
      .filter((funcao) => !doInfo.some((f) => f.funcao === funcao))
      .map((funcao) => ({ funcao, membros: 0 }));
    return [...doInfo, ...extras];
  });

  /** Momentos em uso e os que ainda podem ser adicionados. */
  protected readonly momentosEmUso = computed(() => Object.keys(this.valor().momentos));
  protected readonly momentosLivres = computed(() => MOMENTOS.filter((m) => !(m in this.valor().momentos)));

  protected maximoDaFuncao(membros: number): number {
    return Math.max(1, Math.min(MAXIMO_POR_FUNCAO, membros || MAXIMO_POR_FUNCAO));
  }

  /** Vagas pedidas para a função; funções fora das vagas contam zero. */
  protected vagasDa(funcao: string): number {
    return this.valor().vagas[funcao] ?? 0;
  }

  protected escolherEstrategiaEquipe(estrategiaEquipe: EstrategiaEquipe): void {
    this.valor.update((v) => ({ ...v, estrategiaEquipe }));
  }

  protected escolherEstrategiaMusicas(estrategiaMusicas: EstrategiaMusicas): void {
    this.valor.update((v) => ({ ...v, estrategiaMusicas }));
  }

  protected mudarVaga(funcao: string, delta: number, maximo: number): void {
    this.valor.update((v) => {
      const total = Math.min(Math.max((v.vagas[funcao] ?? 0) + delta, 0), maximo);
      return { ...v, vagas: { ...v.vagas, [funcao]: total } };
    });
  }

  protected mudarMomento(momento: string, delta: number): void {
    this.valor.update((v) => {
      const total = Math.min(Math.max((v.momentos[momento] ?? 0) + delta, 0), MAXIMO_POR_MOMENTO);
      return { ...v, momentos: { ...v.momentos, [momento]: total } };
    });
  }

  protected adicionarMomento(evento: Event): void {
    const select = evento.target as HTMLSelectElement;
    const momento = select.value;
    select.value = '';
    if (!momento) return;
    this.valor.update((v) => ({ ...v, momentos: { ...v.momentos, [momento]: 1 } }));
  }

  protected mudarIntervalo(delta: number): void {
    this.valor.update((v) => ({ ...v, evitarSemanas: Math.min(Math.max(v.evitarSemanas + delta, 0), 12) }));
  }

  protected escolherPeriodo(evento: Event): void {
    const periodoMeses = Number((evento.target as HTMLSelectElement).value);
    this.valor.update((v) => ({ ...v, periodoMeses }));
  }
}
