import {
  MembroCandidato,
  MusicaCandidata,
  ParametrosGeracao,
  inicioDoPeriodo,
  sugerirEquipe,
  sugerirMusicas,
  usoRelativo,
} from './geracao';

const base: ParametrosGeracao = {
  data: '2026-12-06',
  estrategiaEquipe: 'equilibrada',
  estrategiaMusicas: 'rodizio',
  vagas: {},
  momentos: {},
  evitarSemanas: 3,
  periodoMeses: 3,
};

const musica = (
  musicaId: number,
  tipos: string[],
  datasDeUso: string[],
  fracaoConhece: number | null = 0.8,
): MusicaCandidata => ({
  musicaId,
  titulo: `Música ${musicaId}`,
  artista: 'Artista',
  tom: 'G',
  tipos,
  datasDeUso,
  fracaoConhece,
});

const membro = (
  usuarioId: number,
  funcoes: string[],
  extra: Partial<MembroCandidato> = {},
): MembroCandidato => ({
  usuarioId,
  nome: `Pessoa ${usuarioId}`,
  funcoes,
  indisponivel: false,
  escaladoNoDia: false,
  escalasNoPeriodo: 0,
  ultimaEscala: null,
  recusasRecentes: 0,
  naEquipeBase: false,
  ...extra,
});

describe('usoRelativo', () => {
  it('separa a última vez antes da data, a próxima depois e as vezes no período', () => {
    const uso = usoRelativo(
      ['2026-05-01', '2026-10-04', '2026-11-22', '2026-12-13', '2026-12-27'],
      '2026-12-06',
      inicioDoPeriodo('2026-12-06', 3),
    );

    expect(uso).toEqual({
      semanasDesdeUltima: 2,
      semanasAteProxima: 1,
      vezesNoPeriodo: 2,
    });
  });

  it('devolve nulos quando a música nunca foi usada', () => {
    expect(usoRelativo([], '2026-12-06', '2026-09-06')).toEqual({
      semanasDesdeUltima: null,
      semanasAteProxima: null,
      vezesNoPeriodo: 0,
    });
  });
});

describe('sugerirMusicas', () => {
  const parametros = { ...base, momentos: { Abertura: 1, Adorações: 2 } };

  it('escolhe por momento as que estão há mais tempo sem tocar, sem repetir nem usar as recentes', () => {
    const resultado = sugerirMusicas(
      [
        musica(1, ['Abertura'], ['2026-09-06']),
        musica(2, ['Abertura'], ['2026-11-29']),
        musica(3, ['Adoracao'], ['2026-10-04']),
        musica(4, ['Adoracao'], ['2026-08-02']),
        musica(5, ['Adoracao'], ['2026-11-22']),
        musica(6, ['Adoracao'], ['2026-11-01']),
      ],
      parametros,
    );

    expect(resultado.itens.map((i) => [i.momento, i.musicaId])).toEqual([
      ['Abertura', 1],
      ['Adorações', 4],
      ['Adorações', 3],
    ]);
    expect(resultado.avisos).toEqual([]);
    expect(resultado.itens[0].motivos[0]).toBe('Não tocada há 13 semanas');
    // As alternativas que respeitam as regras vêm antes das tocadas recentemente.
    expect(resultado.itens[1].alternativas.map((a) => a.musicaId)).toEqual([
      6, 5,
    ]);
  });

  it('considera a música já agendada para perto da data como recente', () => {
    const resultado = sugerirMusicas(
      [
        musica(1, ['Abertura'], ['2026-09-06', '2026-12-13']),
        musica(2, ['Abertura'], ['2026-10-04']),
      ],
      { ...base, momentos: { Abertura: 1 } },
    );

    expect(resultado.itens[0].musicaId).toBe(2);
  });

  it('quando só sobram músicas recentes, o motivo diz que foram tocadas na última semana', () => {
    const resultado = sugerirMusicas(
      [musica(1, ['Abertura'], ['2026-12-03'])],
      { ...base, momentos: { Abertura: 1 } },
    );

    expect(resultado.itens[0].motivos[0]).toBe('Tocada na última semana');
    expect(resultado.avisos).toHaveLength(1);
  });

  it('músicas sem tipo valem como adoração e a estratégia mais tocadas prefere as populares', () => {
    const resultado = sugerirMusicas(
      [
        musica(1, [], ['2026-08-01']),
        musica(2, [], ['2026-10-04', '2026-10-18', '2026-11-01']),
        musica(3, ['Solo'], ['2026-10-04']),
      ],
      {
        ...base,
        momentos: { Adorações: 1 },
        estrategiaMusicas: 'mais_tocadas',
      },
    );

    expect(resultado.itens.map((i) => i.musicaId)).toEqual([2]);
    expect(resultado.itens[0].motivos).toContain('3 vezes em 3 meses');
  });

  it('relaxa as regras avisando quando faltam músicas elegíveis', () => {
    const resultado = sugerirMusicas(
      [
        musica(1, ['Adoracao'], ['2026-09-06']),
        musica(2, ['Adoracao'], []),
        musica(3, ['Adoracao'], ['2026-11-29']),
      ],
      { ...base, momentos: { Adorações: 3 } },
    );

    expect(resultado.itens.map((i) => i.musicaId)).toEqual([1, 2, 3]);
    expect(resultado.avisos).toEqual([
      'Poucas músicas elegíveis para Adorações: incluí 2 músicas ainda não tocada ou tocada recentemente.',
    ]);
    expect(resultado.itens[1].motivos[0]).toBe('Ainda não tocada nesta igreja');
  });

  it('avisa quando não há músicas suficientes mesmo relaxando', () => {
    const resultado = sugerirMusicas([musica(1, ['Apelo'], ['2026-09-06'])], {
      ...base,
      momentos: { Apelo: 2 },
    });

    expect(resultado.itens).toHaveLength(1);
    expect(resultado.avisos).toContain(
      'Só encontrei 1 música para Apelo (você pediu 2).',
    );
  });

  it('"gerar outra sugestão" penaliza o que veio antes', () => {
    const candidatas = [
      musica(1, ['Abertura'], ['2026-08-02']),
      musica(2, ['Abertura'], ['2026-08-09']),
    ];
    const parametrosAbertura = { ...base, momentos: { Abertura: 1 } };

    expect(
      sugerirMusicas(candidatas, parametrosAbertura).itens[0].musicaId,
    ).toBe(1);
    expect(
      sugerirMusicas(candidatas, parametrosAbertura, [1]).itens[0].musicaId,
    ).toBe(2);
  });

  it('ordena os momentos como no culto', () => {
    const resultado = sugerirMusicas(
      [
        musica(1, ['Apelo'], ['2026-08-01']),
        musica(2, ['Abertura'], ['2026-08-01']),
      ],
      { ...base, momentos: { Apelo: 1, Abertura: 1 } },
    );

    expect(resultado.itens.map((i) => i.momento)).toEqual([
      'Abertura',
      'Apelo',
    ]);
  });
});

describe('sugerirEquipe', () => {
  const parametros = { ...base, vagas: { Vocal: 1, Violão: 1 } };

  it('equilibrada: escolhe quem tocou menos e explica o motivo', () => {
    const resultado = sugerirEquipe(
      [
        membro(1, ['Vocal'], {
          escalasNoPeriodo: 6,
          ultimaEscala: '2026-11-29',
        }),
        membro(2, ['Vocal'], {
          escalasNoPeriodo: 2,
          ultimaEscala: '2026-11-08',
        }),
        membro(3, ['Violão'], { escalasNoPeriodo: 4 }),
      ],
      parametros,
    );

    expect(resultado.itens.map((i) => [i.funcao, i.usuarioId])).toEqual([
      ['Vocal', 2],
      ['Violão', 3],
    ]);
    expect(resultado.itens[0].motivos[0]).toBe(
      '2 escalas em 3 meses (média 4,0)',
    );
    expect(resultado.itens[0].alternativas.map((a) => a.usuarioId)).toEqual([
      1,
    ]);
    expect(resultado.itens[1].motivos[0]).toBe(
      'Única opção disponível para violão nesta data',
    );
  });

  it('rodízio: escolhe quem está há mais tempo sem ser escalado', () => {
    const resultado = sugerirEquipe(
      [
        membro(1, ['Vocal'], {
          escalasNoPeriodo: 1,
          ultimaEscala: '2026-11-29',
        }),
        membro(2, ['Vocal'], {
          escalasNoPeriodo: 3,
          ultimaEscala: '2026-09-20',
        }),
      ],
      { ...base, vagas: { Vocal: 1 }, estrategiaEquipe: 'rodizio' },
    );

    expect(resultado.itens[0].usuarioId).toBe(2);
  });

  it('manter base: prioriza quem estava na última escala do culto', () => {
    const resultado = sugerirEquipe(
      [
        membro(1, ['Vocal'], { escalasNoPeriodo: 0 }),
        membro(2, ['Vocal'], { escalasNoPeriodo: 9, naEquipeBase: true }),
      ],
      { ...base, vagas: { Vocal: 1 }, estrategiaEquipe: 'manter_base' },
    );

    expect(resultado.itens[0].usuarioId).toBe(2);
    expect(resultado.itens[0].motivos).toContain(
      'Estava na última escala deste culto',
    );
  });

  it('exclui indisponíveis e quem já está em outro culto no dia, e avisa das vagas sem ninguém', () => {
    const resultado = sugerirEquipe(
      [
        membro(1, ['Vocal'], { indisponivel: true }),
        membro(2, ['Vocal'], { escaladoNoDia: true }),
        membro(3, ['Violão']),
      ],
      parametros,
    );

    expect(resultado.itens.map((i) => i.usuarioId)).toEqual([3]);
    expect(resultado.avisos).toEqual([
      'Ninguém disponível para Vocal nesta data.',
    ]);
  });

  it('preenche primeiro a função mais escassa e nunca repete a pessoa', () => {
    const resultado = sugerirEquipe(
      [
        membro(1, ['Vocal', 'Violão'], { escalasNoPeriodo: 0 }),
        membro(2, ['Vocal'], { escalasNoPeriodo: 5 }),
      ],
      parametros,
    );

    expect(resultado.itens.map((i) => [i.funcao, i.usuarioId])).toEqual([
      ['Vocal', 2],
      ['Violão', 1],
    ]);
    expect(new Set(resultado.itens.map((i) => i.usuarioId)).size).toBe(2);
  });

  it('desconta quem recusou escalas recentes e quem veio na sugestão anterior', () => {
    const membros = [
      membro(1, ['Vocal'], { recusasRecentes: 2 }),
      membro(2, ['Vocal']),
      membro(3, ['Vocal']),
    ];
    const vocal = { ...base, vagas: { Vocal: 1 } };

    expect(sugerirEquipe(membros, vocal).itens[0].usuarioId).toBe(2);
    expect(sugerirEquipe(membros, vocal, [2]).itens[0].usuarioId).toBe(3);
    expect(sugerirEquipe([membros[0]], vocal).itens[0].motivos).toContain(
      'Recusou 2 escalas recentemente',
    );
  });

  it('ignora quem não tem nenhuma função cadastrada', () => {
    const resultado = sugerirEquipe([membro(1, [])], {
      ...base,
      vagas: { Vocal: 1 },
    });

    expect(resultado.itens).toEqual([]);
  });
});
