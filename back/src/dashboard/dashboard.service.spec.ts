import { Test } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { EscalacoesService } from '../escalacoes/escalacoes.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificacoesService } from '../notificacoes/notificacoes.service';
import { DisponibilidadeService } from '../indisponibilidades/disponibilidade.service';

describe('Dashboard: escalacoes do dia', () => {
  const prisma = {
    escalacaoMusico: { findMany: jest.fn(), count: jest.fn() },
    musicaEscalada: { count: jest.fn() },
    confirmacaoMusica: { count: jest.fn() },
  };
  let dashboard: DashboardService;
  let escalacoes: EscalacoesService;

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        DashboardService,
        EscalacoesService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificacoesService, useValue: {} },
        { provide: DisponibilidadeService, useValue: {} },
      ],
    }).compile();
    dashboard = module.get(DashboardService);
    escalacoes = module.get(EscalacoesService);
    prisma.escalacaoMusico.findMany.mockResolvedValue([]);
    prisma.escalacaoMusico.count.mockResolvedValue(1);
    prisma.musicaEscalada.count.mockResolvedValue(2);
    prisma.confirmacaoMusica.count.mockResolvedValue(2);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    ['2026-11-30T20:59:59-03:00', '2026-11-30'],
    ['2026-11-30T21:09:38-03:00', '2026-11-30'],
    ['2026-12-01T00:00:00-03:00', '2026-12-01'],
    ['2026-12-31T23:59:59-03:00', '2026-12-31'],
  ])(
    'mantem lista e contadores no mesmo dia de Brasilia em %s',
    async (now, day) => {
      jest.setSystemTime(new Date(now));
      const dataCulto = { gte: new Date(`${day}T00:00:00.000Z`) };
      const stats = await dashboard.getStats(7);
      await dashboard.getEscalacoes(7);
      await escalacoes.getPendentesCount(7);

      expect(prisma.escalacaoMusico.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { usuarioId: 7, repertorio: { dataCulto } },
        }),
      );
      expect(prisma.escalacaoMusico.count).toHaveBeenCalledWith({
        where: { usuarioId: 7, repertorio: { dataCulto } },
      });
      expect(prisma.musicaEscalada.count).toHaveBeenCalledWith({
        where: { escalacao: { usuarioId: 7, repertorio: { dataCulto } } },
      });
      expect(prisma.confirmacaoMusica.count).toHaveBeenCalledTimes(2);
      for (const [query] of prisma.confirmacaoMusica.count.mock.calls) {
        expect(query).toEqual({
          where: {
            status: 'pendente',
            musicaEscalada: {
              escalacao: { usuarioId: 7, repertorio: { dataCulto } },
            },
          },
        });
      }
      expect(prisma.escalacaoMusico.count).toHaveBeenCalledWith({
        where: {
          usuarioId: 7,
          statusPresenca: 'pendente',
          musicasEscaladas: { some: {} },
          repertorio: { dataCulto, pedirConfirmacao: true },
        },
      });
      // Aguardando confirmação soma músicas sem resposta (2) e presenças pendentes (1).
      expect(stats.map((stat) => stat.value)).toEqual([1, 2, 3]);
    },
  );

  it('preserva o dia e mes da data de calendario no resumo da escalacao', async () => {
    jest.setSystemTime(new Date('2026-11-30T21:09:38-03:00'));
    prisma.escalacaoMusico.findMany.mockResolvedValue([
      {
        id: 12,
        repertorioId: 8,
        repertorio: {
          dataCulto: new Date('2026-11-30T00:00:00.000Z'),
          tipoCulto: 'Culto Celebracao',
          horario: '18:00',
        },
        musicasEscaladas: [{ musicaId: 1 }, { musicaId: 2 }],
      },
    ]);

    await expect(dashboard.getEscalacoes(7)).resolves.toEqual([
      {
        id: 12,
        repertorioId: 8,
        mes: 'NOV',
        dia: 30,
        titulo: 'Culto Celebracao',
        totalMusicas: 2,
        totalParticipacoes: 2,
        horario: '18:00',
      },
    ]);
  });
});
