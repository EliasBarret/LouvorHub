import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DisponibilidadeService } from '../indisponibilidades/disponibilidade.service';
import { GeracaoEscalaService } from './geracao-escala.service';

describe('GeracaoEscalaService', () => {
  const prisma = {
    tipoCulto: { findUnique: jest.fn() },
    membroIgreja: { findMany: jest.fn() },
    musica: { findMany: jest.fn() },
    repertorioMusica: { findMany: jest.fn() },
    confirmacaoMusica: { findMany: jest.fn() },
    repertorio: { findFirst: jest.fn(), count: jest.fn(), findMany: jest.fn() },
    escalacaoMusico: { findMany: jest.fn() },
    preferenciaGeracao: { findUnique: jest.fn(), upsert: jest.fn() },
  };
  const disponibilidade = {
    validarAcesso: jest.fn(),
    getDisponibilidade: jest.fn(),
  };
  const service = new GeracaoEscalaService(
    prisma as unknown as PrismaService,
    disponibilidade as unknown as DisponibilidadeService,
  );
  const ministro = { id: 9, perfil: 'Ministro' as const };

  const vinculo = (
    id: number,
    nome: string,
    instrumentos: string[],
    perfil = 'Musico',
  ) => ({
    usuarioId: id,
    perfil,
    usuario: { id, nome, instrumentos, perfil },
  });
  const situacao = (usuarioId: number, extra: object = {}) => ({
    usuarioId,
    status: 'disponivel',
    motivo: null,
    detalhe: null,
    escalasNoPeriodo: 0,
    ultimaEscala: null,
    ...extra,
  });
  const dia = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-12-01T12:00:00.000Z'));
    disponibilidade.validarAcesso.mockResolvedValue(undefined);
    prisma.tipoCulto.findUnique.mockResolvedValue({
      id: 1,
      nome: 'Culto da Manhã',
      diasSemana: [0],
      igrejaId: 5,
    });
    prisma.membroIgreja.findMany.mockResolvedValue([
      vinculo(1, 'Ana', ['Voz']),
      vinculo(2, 'Bia', ['Vocais']),
      vinculo(3, 'Caio', ['Violão']),
      vinculo(4, 'Davi', [], 'Sonoplasta'),
      vinculo(5, 'Eli', []),
    ]);
    prisma.musica.findMany.mockResolvedValue([
      {
        id: 10,
        titulo: 'Abertura A',
        artista: 'X',
        tom: 'G',
        tipos: ['Abertura'],
      },
      {
        id: 11,
        titulo: 'Abertura B',
        artista: 'X',
        tom: 'D',
        tipos: ['Abertura'],
      },
      {
        id: 12,
        titulo: 'Adoração A',
        artista: 'X',
        tom: 'E',
        tipos: ['Adoracao'],
      },
      { id: 13, titulo: 'Adoração B', artista: 'X', tom: 'A', tipos: [] },
    ]);
    prisma.repertorioMusica.findMany.mockResolvedValue([
      { musicaId: 10, repertorio: { dataCulto: dia('2026-09-06') } },
      { musicaId: 11, repertorio: { dataCulto: dia('2026-11-29') } },
      { musicaId: 12, repertorio: { dataCulto: dia('2026-10-04') } },
      { musicaId: 13, repertorio: { dataCulto: dia('2026-08-02') } },
    ]);
    prisma.confirmacaoMusica.findMany.mockResolvedValue([
      { musicaId: 10, status: 'conhece' },
      { musicaId: 10, status: 'nao_conhece' },
    ]);
    prisma.repertorio.findFirst.mockResolvedValue({
      id: 7,
      nome: 'Culto da Manhã',
      dataCulto: dia('2026-11-29'),
      blocos: [
        { nome: 'Abertura', _count: { musicas: 1 } },
        { nome: 'Adorações', _count: { musicas: 1 } },
      ],
      escalacoes: [
        {
          usuarioId: 1,
          usuario: { perfil: 'Cantor' },
          musicasEscaladas: [{ instrumento: 'Cantor' }],
        },
        {
          usuarioId: 3,
          usuario: { perfil: 'Musico' },
          musicasEscaladas: [{ instrumento: 'Violão' }],
        },
        {
          usuarioId: 4,
          usuario: { perfil: 'Sonoplasta' },
          musicasEscaladas: [],
        },
      ],
    });
    prisma.repertorio.count.mockResolvedValue(10);
    prisma.repertorio.findMany.mockResolvedValue([]);
    prisma.escalacaoMusico.findMany.mockResolvedValue([]);
    prisma.preferenciaGeracao.findUnique.mockResolvedValue(null);
    disponibilidade.getDisponibilidade.mockResolvedValue([
      situacao(1, { escalasNoPeriodo: 6 }),
      situacao(2, { escalasNoPeriodo: 1 }),
      situacao(3),
      situacao(5),
    ]);
  });

  afterEach(() => jest.useRealTimers());

  it('sugere músicas e equipe usando a estrutura e a composição da última escala do culto', async () => {
    const sugestao = await service.sugerir(ministro, {
      igrejaId: 5,
      tipoCultoId: 1,
      data: '2026-12-06',
    });

    expect(disponibilidade.validarAcesso).toHaveBeenCalledWith(ministro, 5);
    expect(sugestao.parametros.momentos).toEqual({ Abertura: 1, Adorações: 1 });
    expect(sugestao.parametros.vagas).toEqual({ Vocal: 1, Violão: 1 });
    expect(sugestao.musicas.map((m) => [m.momento, m.musicaId])).toEqual([
      ['Abertura', 10],
      ['Adorações', 13],
    ]);
    expect(sugestao.musicas[0].motivos).toContain(
      '50% da equipe marcou "conheço"',
    );
    expect(sugestao.equipe.map((m) => [m.funcao, m.usuarioId])).toEqual([
      ['Vocal', 2],
      ['Violão', 3],
    ]);
    expect(sugestao.poucoHistorico).toBe(false);
    expect(prisma.preferenciaGeracao.upsert).not.toHaveBeenCalled();
  });

  it('não escala indisponíveis nem quem já está em outro culto no dia', async () => {
    disponibilidade.getDisponibilidade.mockResolvedValue([
      situacao(1),
      situacao(2, { status: 'indisponivel' }),
      situacao(3, { status: 'escalado_no_dia' }),
      situacao(5),
    ]);

    const sugestao = await service.sugerir(ministro, {
      igrejaId: 5,
      tipoCultoId: 1,
      data: '2026-12-06',
    });

    expect(sugestao.equipe.map((m) => m.usuarioId)).toEqual([1]);
    expect(sugestao.avisos).toContain(
      'Ninguém disponível para Violão nesta data.',
    );
  });

  it('avisa quando o histórico do culto é pequeno', async () => {
    prisma.repertorio.count.mockResolvedValue(2);
    prisma.repertorio.findFirst.mockResolvedValue(null);

    const sugestao = await service.sugerir(ministro, {
      igrejaId: 5,
      tipoCultoId: 1,
      data: '2026-12-06',
    });

    expect(sugestao.poucoHistorico).toBe(true);
    expect(sugestao.avisos[0]).toContain('poucas escalas deste culto');
    expect(sugestao.parametros.vagas).toEqual({ Vocal: 2, Violão: 1 });
  });

  it('"gerar outra sugestão" evita repetir as escolhas anteriores', async () => {
    disponibilidade.getDisponibilidade.mockResolvedValue([
      situacao(1, { escalasNoPeriodo: 1, ultimaEscala: '2026-11-22' }),
      situacao(2, { escalasNoPeriodo: 1, ultimaEscala: '2026-11-22' }),
      situacao(3),
    ]);
    const primeira = await service.sugerir(ministro, {
      igrejaId: 5,
      tipoCultoId: 1,
      data: '2026-12-06',
    });
    expect(primeira.equipe.find((m) => m.funcao === 'Vocal')?.usuarioId).toBe(
      1,
    );

    const outra = await service.sugerir(ministro, {
      igrejaId: 5,
      tipoCultoId: 1,
      data: '2026-12-06',
      penalizar: {
        musicaIds: primeira.musicas.map((m) => m.musicaId),
        usuarioIds: primeira.equipe.map((m) => m.usuarioId),
      },
    });

    expect(outra.equipe.find((m) => m.funcao === 'Vocal')?.usuarioId).toBe(2);
    expect(outra.musicas.map((m) => m.musicaId)).not.toEqual(
      primeira.musicas.map((m) => m.musicaId),
    );
  });

  it('rejeita data inválida, vagas inválidas e culto de outra igreja', async () => {
    await expect(
      service.sugerir(ministro, { igrejaId: 5, data: '2026-02-31' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.sugerir(ministro, {
        igrejaId: 5,
        tipoCultoId: 1,
        data: '2026-12-06',
        vagas: { Vocal: -1 },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    prisma.tipoCulto.findUnique.mockResolvedValue({
      id: 1,
      nome: 'Outro',
      diasSemana: [],
      igrejaId: 9,
    });
    await expect(
      service.sugerir(ministro, {
        igrejaId: 5,
        tipoCultoId: 1,
        data: '2026-12-06',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  describe('sugerirMes', () => {
    it('sugere cada domingo do mês, pulando datas que já têm escala, e reparte a equipe', async () => {
      prisma.repertorio.findMany.mockResolvedValue([
        { id: 70, nome: 'Culto da Manhã', dataCulto: dia('2026-12-13') },
      ]);

      const mes = await service.sugerirMes(ministro, {
        igrejaId: 5,
        tipoCultoId: 1,
        mes: '2026-12',
        vagas: { Vocal: 1 },
        momentos: { Abertura: 1 },
      });

      expect(mes.escalas.map((e) => e.data)).toEqual([
        '2026-12-06',
        '2026-12-13',
        '2026-12-20',
        '2026-12-27',
      ]);
      expect(mes.escalas[1].jaExiste).toEqual({
        id: 70,
        nome: 'Culto da Manhã',
      });
      expect(mes.escalas[1].sugestao).toBeUndefined();

      const vocais = [0, 2, 3].map(
        (i) => mes.escalas[i].sugestao?.equipe[0].usuarioId,
      );
      expect(vocais[0]).toBe(2);
      expect(vocais[1]).not.toBe(vocais[0]);
      expect(new Set(vocais).size).toBeGreaterThan(1);
      const aberturas = [0, 2, 3].map(
        (i) => mes.escalas[i].sugestao?.musicas[0].musicaId,
      );
      // A música usada numa data conta como recente nas seguintes (intervalo mínimo de 3 semanas).
      expect(aberturas).toEqual([10, 11, 10]);
    });

    it('marca como passadas as datas anteriores a hoje', async () => {
      jest.setSystemTime(new Date('2026-12-15T12:00:00.000Z'));

      const mes = await service.sugerirMes(ministro, {
        igrejaId: 5,
        tipoCultoId: 1,
        mes: '2026-12',
      });

      expect(mes.escalas.filter((e) => e.passada).map((e) => e.data)).toEqual([
        '2026-12-06',
        '2026-12-13',
      ]);
      expect(mes.escalas.filter((e) => e.sugestao).map((e) => e.data)).toEqual([
        '2026-12-20',
        '2026-12-27',
      ]);
    });

    it('pede os dias da semana quando o culto não os tem', async () => {
      prisma.tipoCulto.findUnique.mockResolvedValue({
        id: 1,
        nome: 'Culto',
        diasSemana: [],
        igrejaId: 5,
      });

      await expect(
        service.sugerirMes(ministro, {
          igrejaId: 5,
          tipoCultoId: 1,
          mes: '2026-12',
        }),
      ).rejects.toThrow('Cadastre os dias da semana');
    });
  });

  describe('parâmetros e preferências', () => {
    it('devolve as funções da igreja, os padrões do culto e a preferência salva', async () => {
      prisma.preferenciaGeracao.findUnique.mockResolvedValue({
        config: { estrategiaEquipe: 'rodizio' },
      });

      const parametros = await service.getParametros(ministro, 5, 1);

      expect(parametros.funcoesDisponiveis).toEqual([
        { funcao: 'Vocal', membros: 2 },
        { funcao: 'Violão', membros: 1 },
      ]);
      expect(parametros.vagasPadrao).toEqual({ Vocal: 1, Violão: 1 });
      expect(parametros.momentosPadrao).toEqual({ Abertura: 1, Adorações: 1 });
      expect(parametros.baseadoEm).toEqual({
        repertorioId: 7,
        nome: 'Culto da Manhã',
        dataCulto: '2026-11-29',
      });
      expect(parametros.preferencia).toEqual({ estrategiaEquipe: 'rodizio' });
      expect(parametros.poucoHistorico).toBe(false);
    });

    it('salva a preferência normalizada por igreja e culto', async () => {
      const config = await service.salvarPreferencia(ministro, {
        igrejaId: 5,
        tipoCultoId: 1,
        estrategiaEquipe: 'manter_base',
        vagas: { Vocal: 2, Baixo: 0 },
      });

      expect(config).toEqual({
        estrategiaEquipe: 'manter_base',
        estrategiaMusicas: 'rodizio',
        vagas: { Vocal: 2 },
        momentos: {},
        evitarSemanas: 3,
        periodoMeses: 3,
      });
      expect(prisma.preferenciaGeracao.upsert).toHaveBeenCalledWith({
        where: { igrejaId_tipoCultoId: { igrejaId: 5, tipoCultoId: 1 } },
        create: { igrejaId: 5, tipoCultoId: 1, config },
        update: { config },
      });
    });
  });
});
