import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfigGeracao, ParametrosGeracaoInfo } from '../../../models';
import { ParametrosGeracaoComponent } from './parametros-geracao.component';

const info: ParametrosGeracaoInfo = {
  funcoesDisponiveis: [
    { funcao: 'Vocal', membros: 2 },
    { funcao: 'Violão', membros: 1 },
  ],
  vagasPadrao: { Vocal: 2, 'Violão': 1 },
  momentosPadrao: { Abertura: 1, 'Adorações': 3 },
  baseadoEm: { repertorioId: 7, nome: 'Culto da Manhã', dataCulto: '2026-11-29' },
  preferencia: null,
  escalasDoCulto: 2,
  poucoHistorico: true,
};

@Component({
  imports: [ParametrosGeracaoComponent],
  template: `<app-ne-parametros-geracao [info]="info" [(valor)]="valor" [(salvarPadrao)]="padrao" />`,
})
class AnfitriaComponent {
  info = info;
  valor = signal<ConfigGeracao>({
    estrategiaEquipe: 'equilibrada',
    estrategiaMusicas: 'rodizio',
    vagas: { Vocal: 2, 'Violão': 1 },
    momentos: { Abertura: 1, 'Adorações': 3 },
    evitarSemanas: 3,
    periodoMeses: 3,
  });
  padrao = signal(false);
}

describe('ParametrosGeracaoComponent', () => {
  let fixture: ComponentFixture<AnfitriaComponent>;
  let anfitria: AnfitriaComponent;
  const raiz = () => fixture.nativeElement as HTMLElement;
  const botao = (rotulo: string) =>
    raiz().querySelector<HTMLButtonElement>(`button[aria-label="${rotulo}"]`)!;

  beforeEach(() => {
    fixture = TestBed.createComponent(AnfitriaComponent);
    anfitria = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('resume a equipe e mostra as funções da igreja com a quantidade de vagas', () => {
    expect(raiz().textContent).toContain('Equilibrada · 3 vagas');
    expect(raiz().textContent).toContain('Vocal');
    expect(raiz().textContent).toContain('(2 pessoas)');
  });

  it('muda as vagas dentro dos limites da função', () => {
    botao('Mais Violão').click();
    fixture.detectChanges();
    expect(anfitria.valor().vagas['Violão']).toBe(1);
    expect(botao('Mais Violão').disabled).toBeTrue();

    botao('Menos Vocal').click();
    botao('Menos Vocal').click();
    fixture.detectChanges();
    expect(anfitria.valor().vagas['Vocal']).toBe(0);
    expect(botao('Menos Vocal').disabled).toBeTrue();
  });

  it('troca a estratégia da equipe e do culto', () => {
    const estrategias = Array.from(raiz().querySelectorAll<HTMLButtonElement>('[aria-label="Estratégia da equipe"] button'));
    estrategias.find((b) => b.textContent?.includes('Manter base'))!.click();
    fixture.detectChanges();

    expect(anfitria.valor().estrategiaEquipe).toBe('manter_base');
    expect(raiz().textContent).toContain('só troca quem estiver indisponível');
  });

  it('ajusta músicas por momento e o intervalo de repetição', () => {
    Array.from(raiz().querySelectorAll<HTMLButtonElement>('button[aria-expanded]'))
      .find((b) => b.textContent?.includes('Sugerir músicas'))!
      .click();
    fixture.detectChanges();

    botao('Mais músicas em Adorações').click();
    botao('Mais semanas').click();
    fixture.detectChanges();

    expect(anfitria.valor().momentos['Adorações']).toBe(4);
    expect(anfitria.valor().evitarSemanas).toBe(4);
  });

  it('avisa do histórico curto e permite salvar como padrão', () => {
    expect(raiz().textContent).toContain('poucas escalas deste culto');

    raiz().querySelector<HTMLButtonElement>('button[role="checkbox"]')!.click();
    fixture.detectChanges();

    expect(anfitria.padrao()).toBeTrue();
  });
});
