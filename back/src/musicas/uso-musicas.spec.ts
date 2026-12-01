import { agregarUsoMusicas, menosMeses } from './uso-musicas';

describe('agregarUsoMusicas', () => {
  const hoje = new Date('2026-12-01T00:00:00.000Z');
  const inicio = menosMeses(hoje, 3);
  const dia = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

  it('calcula última vez, próxima vez e vezes no período', () => {
    const uso = agregarUsoMusicas(
      [
        { musicaId: 1, dataCulto: dia('2026-11-29') },
        { musicaId: 1, dataCulto: dia('2026-10-04') },
        { musicaId: 1, dataCulto: dia('2026-05-10') },
        { musicaId: 1, dataCulto: dia('2026-12-13') },
        { musicaId: 1, dataCulto: dia('2026-12-06') },
        { musicaId: 2, dataCulto: dia('2026-09-01') },
      ],
      hoje,
      inicio,
    );

    expect(uso).toEqual([
      {
        musicaId: 1,
        ultimaVez: '2026-11-29',
        proximaVez: '2026-12-06',
        vezesNoPeriodo: 2,
      },
      {
        musicaId: 2,
        ultimaVez: '2026-09-01',
        proximaVez: null,
        vezesNoPeriodo: 1,
      },
    ]);
  });

  it('conta o culto de hoje como já realizado', () => {
    expect(
      agregarUsoMusicas(
        [{ musicaId: 3, dataCulto: dia('2026-12-01') }],
        hoje,
        inicio,
      ),
    ).toEqual([
      {
        musicaId: 3,
        ultimaVez: '2026-12-01',
        proximaVez: null,
        vezesNoPeriodo: 1,
      },
    ]);
  });

  it('não devolve nada para músicas sem uso', () => {
    expect(agregarUsoMusicas([], hoje, inicio)).toEqual([]);
  });

  it('volta meses sem estourar o fim do mês', () => {
    expect(menosMeses(dia('2026-12-01'), 3).toISOString().slice(0, 10)).toBe(
      '2026-09-01',
    );
    expect(menosMeses(dia('2027-01-15'), 12).toISOString().slice(0, 10)).toBe(
      '2026-01-15',
    );
  });
});
