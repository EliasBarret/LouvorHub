import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IndisponibilidadesService } from './indisponibilidades.service';

describe('IndisponibilidadesService', () => {
  const prisma = {
    indisponibilidadeMusico: {
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findFirst: jest.fn(),
      deleteMany: jest.fn(),
    },
    escalacaoMusico: { findMany: jest.fn() },
  };
  const service = new IndisponibilidadesService(
    prisma as unknown as PrismaService,
  );
  const dia = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
  const salva = {
    id: 3,
    dataInicio: dia('2026-12-24'),
    dataFim: dia('2026-12-27'),
    motivo: 'Viagem',
    criadoEm: new Date('2026-12-01T10:00:00Z'),
  };

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-12-01T12:00:00.000Z'));
    prisma.indisponibilidadeMusico.create.mockResolvedValue(salva);
    prisma.indisponibilidadeMusico.update.mockResolvedValue(salva);
    prisma.escalacaoMusico.findMany.mockResolvedValue([]);
  });

  afterEach(() => jest.useRealTimers());

  it('cria o período com o motivo sem espaços e devolve as escalas em que a pessoa já estava', async () => {
    prisma.escalacaoMusico.findMany.mockResolvedValue([
      {
        repertorio: {
          id: 20,
          nome: 'Culto de Natal',
          dataCulto: dia('2026-12-25'),
          horario: '19:00',
        },
      },
    ]);

    const criada = await service.criar(7, {
      dataInicio: '2026-12-24',
      dataFim: '2026-12-27',
      motivo: '  Viagem  ',
    });

    expect(prisma.indisponibilidadeMusico.create).toHaveBeenCalledWith({
      data: {
        usuarioId: 7,
        dataInicio: dia('2026-12-24'),
        dataFim: dia('2026-12-27'),
        motivo: 'Viagem',
      },
    });
    expect(criada).toMatchObject({
      id: 3,
      dataInicio: '2026-12-24',
      dataFim: '2026-12-27',
      escalas: [
        {
          repertorioId: 20,
          nome: 'Culto de Natal',
          dataCulto: '2026-12-25',
          horario: '19:00',
        },
      ],
    });
  });

  it.each([
    ['data inexistente', '2026-02-31', '2026-12-05'],
    ['fim antes do início', '2026-12-10', '2026-12-05'],
    ['período que já passou', '2026-11-01', '2026-11-05'],
    ['mais de um ano', '2026-12-01', '2028-01-01'],
  ])('rejeita %s', async (_nome, dataInicio, dataFim) => {
    await expect(
      service.criar(7, { dataInicio, dataFim }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.indisponibilidadeMusico.create).not.toHaveBeenCalled();
  });

  it('aceita um período que já começou e termina hoje ou depois', async () => {
    await expect(
      service.criar(7, { dataInicio: '2026-11-28', dataFim: '2026-12-01' }),
    ).resolves.toBeDefined();
  });

  it('lista só os períodos que ainda não terminaram, a menos que peçam todos', async () => {
    prisma.indisponibilidadeMusico.findMany.mockResolvedValue([salva]);

    await service.listar(7);
    await service.listar(7, true);

    expect(prisma.indisponibilidadeMusico.findMany).toHaveBeenNthCalledWith(1, {
      where: { usuarioId: 7, dataFim: { gte: dia('2026-12-01') } },
      orderBy: { dataInicio: 'asc' },
    });
    expect(prisma.indisponibilidadeMusico.findMany).toHaveBeenNthCalledWith(2, {
      where: { usuarioId: 7 },
      orderBy: { dataInicio: 'asc' },
    });
  });

  it('só o dono altera ou remove um período', async () => {
    prisma.indisponibilidadeMusico.findFirst.mockResolvedValue(null);
    prisma.indisponibilidadeMusico.deleteMany.mockResolvedValue({ count: 0 });

    await expect(
      service.atualizar(8, 3, {
        dataInicio: '2026-12-24',
        dataFim: '2026-12-27',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remover(8, 3)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.indisponibilidadeMusico.update).not.toHaveBeenCalled();
    expect(prisma.indisponibilidadeMusico.deleteMany).toHaveBeenCalledWith({
      where: { id: 3, usuarioId: 8 },
    });
  });
});
