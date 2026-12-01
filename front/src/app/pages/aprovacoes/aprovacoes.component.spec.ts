import { VisaoGeralConfirmacoes } from '../../models';
import { montarResumoPresenca } from './aprovacoes.component';

const visao = (parcial: Partial<VisaoGeralConfirmacoes>): VisaoGeralConfirmacoes => ({
  repertorioId: 1,
  totalMusicos: 6,
  totalConhecem: 0,
  totalNaoConhecem: 0,
  totalPendentes: 0,
  porMusico: [],
  ...parcial,
});

describe('resumo de presença para aprovação', () => {
  it('resume quem confirmou, quem não poderá e quem aguarda', () => {
    const resumo = montarResumoPresenca(visao({
      pedirConfirmacao: true,
      presenca: { total: 6, confirmados: 4, recusados: 1, pendentes: 1 },
    }));

    expect(resumo).toEqual({
      principal: '4 de 6 confirmaram presença',
      recusados: '1 não poderá',
      pendentes: '1 aguardando',
    });
  });

  it('omite o que está zerado e concorda o verbo com o total', () => {
    const resumo = montarResumoPresenca(visao({
      pedirConfirmacao: true,
      presenca: { total: 2, confirmados: 0, recusados: 2, pendentes: 0 },
    }));
    expect(resumo).toEqual({ principal: '0 de 2 confirmaram presença', recusados: '2 não poderão', pendentes: null });

    const unico = montarResumoPresenca(visao({
      pedirConfirmacao: true,
      presenca: { total: 1, confirmados: 1, recusados: 0, pendentes: 0 },
    }));
    expect(unico?.principal).toBe('1 de 1 confirmou presença');
  });

  it('não mostra nada quando a escala não pede confirmação ou não tem equipe', () => {
    const presenca = { total: 3, confirmados: 3, recusados: 0, pendentes: 0 };
    expect(montarResumoPresenca(visao({ pedirConfirmacao: false, presenca }))).toBeNull();
    expect(montarResumoPresenca(visao({ presenca }))).toBeNull();
    expect(montarResumoPresenca(visao({
      pedirConfirmacao: true,
      presenca: { total: 0, confirmados: 0, recusados: 0, pendentes: 0 },
    }))).toBeNull();
  });
});
