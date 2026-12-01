import { calcularDiffEscalacoes, resolverPares } from './escalacao-diff';

describe('resolverPares', () => {
  it('converte cantores e músicos em pares pessoa + música', () => {
    expect(
      resolverPares([
        {
          musicaId: 10,
          cantores: [1],
          musicos: [{ usuarioId: 2, instrumento: 'Violão' }],
        },
        { musicaId: 11, cantores: [1] },
      ]),
    ).toEqual([
      { usuarioId: 1, musicaId: 10, instrumento: 'Cantor' },
      { usuarioId: 2, musicaId: 10, instrumento: 'Violão' },
      { usuarioId: 1, musicaId: 11, instrumento: 'Cantor' },
    ]);
  });

  it('vale a última função quando a pessoa aparece duas vezes na mesma música', () => {
    expect(
      resolverPares([
        {
          musicaId: 10,
          cantores: [1],
          musicos: [{ usuarioId: 1, instrumento: 'Violão' }],
        },
      ]),
    ).toEqual([{ usuarioId: 1, musicaId: 10, instrumento: 'Violão' }]);
  });
});

describe('calcularDiffEscalacoes', () => {
  const base = [
    { usuarioId: 1, musicaId: 10, instrumento: 'Cantor' },
    { usuarioId: 1, musicaId: 11, instrumento: 'Cantor' },
    { usuarioId: 2, musicaId: 10, instrumento: 'Violão' },
    { usuarioId: 2, musicaId: 11, instrumento: 'Violão' },
  ];

  it('não encontra diferenças quando nada mudou', () => {
    expect(calcularDiffEscalacoes(base, [...base].reverse())).toEqual({
      criar: [],
      trocarInstrumento: [],
      remover: [],
      entraram: [],
      sairam: [],
      alteradas: [],
    });
  });

  it('identifica quem entrou e quem saiu da escala', () => {
    const depois = [
      { usuarioId: 1, musicaId: 10, instrumento: 'Cantor' },
      { usuarioId: 1, musicaId: 11, instrumento: 'Cantor' },
      { usuarioId: 3, musicaId: 10, instrumento: 'Teclado' },
      { usuarioId: 3, musicaId: 11, instrumento: 'Teclado' },
    ];

    const diff = calcularDiffEscalacoes(base, depois);

    expect(diff.entraram).toEqual([3]);
    expect(diff.sairam).toEqual([2]);
    expect(diff.alteradas).toEqual([]);
    expect(diff.criar.map((par) => par.usuarioId)).toEqual([3, 3]);
    expect(diff.remover.map((par) => par.usuarioId)).toEqual([2, 2]);
  });

  it('mantém o par quando só o instrumento muda', () => {
    const depois = base.map((par) =>
      par.usuarioId === 2 && par.musicaId === 11
        ? { ...par, instrumento: 'Guitarra' }
        : par,
    );

    const diff = calcularDiffEscalacoes(base, depois);

    expect(diff.trocarInstrumento).toEqual([
      { usuarioId: 2, musicaId: 11, instrumento: 'Guitarra' },
    ]);
    expect(diff.criar).toEqual([]);
    expect(diff.remover).toEqual([]);
    expect(diff.alteradas).toEqual([2]);
  });

  it('marca como alterada a pessoa que ganhou ou perdeu uma música', () => {
    const depois = [
      ...base.filter((par) => !(par.usuarioId === 2 && par.musicaId === 11)),
      { usuarioId: 1, musicaId: 12, instrumento: 'Cantor' },
    ];

    const diff = calcularDiffEscalacoes(base, depois);

    expect(diff.criar).toEqual([
      { usuarioId: 1, musicaId: 12, instrumento: 'Cantor' },
    ]);
    expect(diff.remover).toEqual([
      { usuarioId: 2, musicaId: 11, instrumento: 'Violão' },
    ]);
    expect(diff.entraram).toEqual([]);
    expect(diff.sairam).toEqual([]);
    expect([...diff.alteradas].sort()).toEqual([1, 2]);
  });

  it('trata a música removida do repertório como saída de quem a tocava', () => {
    const depois = base.filter((par) => par.musicaId !== 11);

    const diff = calcularDiffEscalacoes(base, depois);

    expect(diff.remover).toHaveLength(2);
    expect([...diff.alteradas].sort()).toEqual([1, 2]);
    expect(diff.sairam).toEqual([]);
  });

  it('escala toda a equipe numa música nova sem mexer em quem já estava', () => {
    const nova = [
      { usuarioId: 1, musicaId: 12, instrumento: 'Cantor' },
      { usuarioId: 2, musicaId: 12, instrumento: 'Violão' },
    ];

    const diff = calcularDiffEscalacoes(base, [...base, ...nova]);

    expect(diff.criar).toEqual(nova);
    expect(diff.remover).toEqual([]);
    expect(diff.entraram).toEqual([]);
    expect([...diff.alteradas].sort()).toEqual([1, 2]);
  });

  it('cria toda a equipe quando a escala estava vazia', () => {
    const diff = calcularDiffEscalacoes([], base);

    expect(diff.criar).toHaveLength(4);
    expect([...diff.entraram].sort()).toEqual([1, 2]);
    expect(diff.alteradas).toEqual([]);
  });
});
