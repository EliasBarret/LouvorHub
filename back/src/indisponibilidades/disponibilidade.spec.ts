import { montarDisponibilidade } from './disponibilidade';

describe('montarDisponibilidade', () => {
  const dia = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

  it('marca indisponível, escalado no dia e disponível, com o histórico de cada um', () => {
    const resultado = montarDisponibilidade({
      membros: [1, 2, 3],
      indisponibilidades: [
        {
          usuarioId: 1,
          dataInicio: dia('2026-12-24'),
          dataFim: dia('2026-12-27'),
          motivo: 'Viagem de Natal',
        },
      ],
      conflitosNoDia: [
        { usuarioId: 2, repertorioNome: 'Culto da Manhã', horario: '10:00' },
      ],
      escalasNoPeriodo: [
        { usuarioId: 2, dataCulto: dia('2026-11-08') },
        { usuarioId: 2, dataCulto: dia('2026-11-29') },
        { usuarioId: 3, dataCulto: dia('2026-10-04') },
      ],
    });

    expect(resultado).toEqual([
      {
        usuarioId: 1,
        status: 'indisponivel',
        motivo: 'Viagem de Natal',
        detalhe: '24/12 a 27/12',
        escalasNoPeriodo: 0,
        ultimaEscala: null,
      },
      {
        usuarioId: 2,
        status: 'escalado_no_dia',
        motivo: null,
        detalhe: 'Culto da Manhã · 10:00',
        escalasNoPeriodo: 2,
        ultimaEscala: '2026-11-29',
      },
      {
        usuarioId: 3,
        status: 'disponivel',
        motivo: null,
        detalhe: null,
        escalasNoPeriodo: 1,
        ultimaEscala: '2026-10-04',
      },
    ]);
  });

  it('a indisponibilidade tem prioridade sobre a escala do mesmo dia', () => {
    const [membro] = montarDisponibilidade({
      membros: [7],
      indisponibilidades: [
        {
          usuarioId: 7,
          dataInicio: dia('2026-12-06'),
          dataFim: dia('2026-12-06'),
          motivo: null,
        },
      ],
      conflitosNoDia: [
        { usuarioId: 7, repertorioNome: 'Culto Jovem', horario: null },
      ],
      escalasNoPeriodo: [],
    });

    expect(membro.status).toBe('indisponivel');
    expect(membro.motivo).toBeNull();
  });

  it('mostra só o nome do culto quando ele não tem horário', () => {
    const [membro] = montarDisponibilidade({
      membros: [7],
      indisponibilidades: [],
      conflitosNoDia: [
        { usuarioId: 7, repertorioNome: 'Culto Jovem', horario: null },
      ],
      escalasNoPeriodo: [],
    });

    expect(membro.detalhe).toBe('Culto Jovem');
  });
});
