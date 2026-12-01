import { UsoMusica } from '../../../models';
import { musicaDe } from './store-de-teste';
import { recentes, selosDeUso, sugestoes } from './uso-musica';

const DATA = '2026-12-06';
const uso = (musicaId: number, ultimaVez: string | null, proximaVez: string | null = null): UsoMusica => ({
  musicaId,
  ultimaVez,
  proximaVez,
  vezesNoPeriodo: 1,
});

describe('uso-musica · selos', () => {
  it('sem histórico a música é nunca tocada', () => {
    expect(selosDeUso(undefined, DATA)).toEqual([{ texto: 'nunca tocada nesta igreja', tom: 'info' }]);
  });

  it('destaca a repetição de até duas semanas e deixa neutro o que é mais antigo', () => {
    expect(selosDeUso(uso(1, '2026-12-03'), DATA)).toEqual([{ texto: 'tocada há 3 dias', tom: 'aviso' }]);
    expect(selosDeUso(uso(1, '2026-11-22'), DATA)).toEqual([{ texto: 'tocada há 2 semanas', tom: 'aviso' }]);
    expect(selosDeUso(uso(1, '2026-11-15'), DATA)).toEqual([{ texto: 'há 3 semanas', tom: 'neutro' }]);
    expect(selosDeUso(uso(1, '2026-12-06'), DATA)).toEqual([{ texto: 'tocada no mesmo dia', tom: 'aviso' }]);
  });

  it('avisa quando a música já está em outra escala por perto', () => {
    expect(selosDeUso(uso(1, '2026-10-01', '2026-12-13'), DATA)).toEqual([
      { texto: 'há 9 semanas', tom: 'neutro' },
      { texto: 'já na escala de 13/12', tom: 'aviso' },
    ]);
    expect(selosDeUso(uso(1, null, '2027-01-24'), DATA)).toEqual([{ texto: 'já na escala de 24/01', tom: 'neutro' }]);
  });
});

describe('uso-musica · abas da folha', () => {
  const catalogo = [
    musicaDe(1, { titulo: 'Gloria' }),
    musicaDe(2, { titulo: 'Bondade' }),
    musicaDe(3, { titulo: 'Aleluia' }),
    musicaDe(4, { titulo: 'Cristo' }),
    musicaDe(5, { titulo: 'Dia' }),
    musicaDe(6, { titulo: 'Ainda' }),
  ];
  const historico = new Map([
    [1, uso(1, '2026-10-25')],
    [2, uso(2, '2026-11-15')],
    [3, uso(3, '2026-11-29')],
    [5, uso(5, '2026-11-22')],
    [6, uso(6, '2026-09-01', '2026-12-13')],
  ]);

  it('sugere primeiro as que estão há mais tempo sem tocar e depois as nunca tocadas, por título', () => {
    expect(sugestoes(catalogo, historico, DATA).map((m) => m.titulo)).toEqual(['Gloria', 'Bondade', 'Cristo']);
  });

  it('lista como recentes as tocadas nas últimas quatro semanas, das mais novas para as mais antigas', () => {
    expect(recentes(catalogo, historico, DATA).map((m) => m.titulo)).toEqual(['Aleluia', 'Dia', 'Bondade']);
  });
});
