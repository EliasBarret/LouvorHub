import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificacoesService } from '../notificacoes/notificacoes.service';
import { RepertoriosService } from './repertorios.service';

describe('RepertoriosService - sonoplastas', () => {
  const prisma = {
    repertorio: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    $transaction: jest.fn((queries: Promise<unknown>[]) =>
      Promise.all(queries),
    ),
    usuario: { findMany: jest.fn() },
    membroIgreja: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    escalacaoMusico: { createMany: jest.fn(), deleteMany: jest.fn() },
    aprovacaoRepertorio: { deleteMany: jest.fn() },
    repertorioMusica: { deleteMany: jest.fn() },
    blocoRepertorio: { deleteMany: jest.fn() },
  };
  const notificacoes = {
    getEscaladosPorRepertorio: jest.fn(),
    notificarEscalacao: jest.fn(),
    getPastoresAdmsPorIgreja: jest.fn(),
    notificarRepertorioPendenteAprovacao: jest.fn(),
  };
  const service = new RepertoriosService(
    prisma as unknown as PrismaService,
    notificacoes as unknown as NotificacoesService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((queries: Promise<unknown>[]) =>
      Promise.all(queries),
    );
    prisma.repertorio.create.mockResolvedValue({ id: 20 });
    prisma.repertorio.update.mockResolvedValue({ id: 20, igrejaId: 5 });
    prisma.repertorio.findUnique.mockResolvedValue({
      id: 20,
      musicas: [],
      blocos: [],
      escalacoes: [],
    });
    prisma.repertorio.findMany.mockResolvedValue([]);
    prisma.repertorio.count.mockResolvedValue(0);
    prisma.usuario.findMany.mockResolvedValue([]);
    prisma.membroIgreja.findMany.mockResolvedValue([]);
    prisma.escalacaoMusico.createMany.mockResolvedValue({ count: 0 });
    notificacoes.getEscaladosPorRepertorio.mockResolvedValue([]);
    notificacoes.getPastoresAdmsPorIgreja.mockResolvedValue([]);
  });

  it('inclui todos os sonoplastas ao criar um repertório', async () => {
    prisma.usuario.findMany.mockResolvedValue([{ id: 4 }, { id: 9 }]);

    await service.create(
      {
        nome: 'Culto de domingo',
        dataCulto: '2026-12-06',
        tipoCulto: 'Culto',
        igrejaId: 5,
      },
      1,
    );

    expect(prisma.escalacaoMusico.createMany).toHaveBeenCalledWith({
      data: [
        { repertorioId: 20, usuarioId: 4 },
        { repertorioId: 20, usuarioId: 9 },
      ],
      skipDuplicates: true,
    });
  });

  it('impede vincular sonoplasta manualmente a uma música', async () => {
    prisma.usuario.findMany.mockResolvedValue([{ id: 4 }]);

    await expect(
      service.create(
        {
          nome: 'Culto de domingo',
          dataCulto: '2026-12-06',
          tipoCulto: 'Culto',
          igrejaId: 5,
          musicas: [{ musicaId: 30, cantores: [4] }],
        },
        1,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.repertorio.create).not.toHaveBeenCalled();
  });

  it('reaplica a escalação automática ao editar um repertório', async () => {
    prisma.usuario.findMany.mockResolvedValue([{ id: 4 }]);

    await service.update(20, {
      nome: 'Culto atualizado',
      dataCulto: '2026-12-06',
      tipoCulto: 'Culto',
      igrejaId: 5,
    });

    expect(prisma.escalacaoMusico.createMany).toHaveBeenCalledWith({
      data: [{ repertorioId: 20, usuarioId: 4 }],
      skipDuplicates: true,
    });
  });

  it('limita a listagem às igrejas vinculadas ao sonoplasta', async () => {
    prisma.membroIgreja.findMany.mockResolvedValue([{ igrejaId: 5 }]);

    await service.getAll(0, 50, { id: 4, perfil: 'Sonoplasta' });

    expect(prisma.repertorio.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { igrejaId: { in: [5] } },
      }),
    );
  });

  it('não permite ao sonoplasta abrir repertórios de igrejas sem vínculo', async () => {
    prisma.repertorio.findUnique.mockResolvedValue({
      id: 20,
      igrejaId: 6,
      musicas: [],
      blocos: [],
      escalacoes: [],
    });
    prisma.membroIgreja.findUnique.mockResolvedValue(null);

    await expect(
      service.getByIdForUsuario(20, { id: 4, perfil: 'Sonoplasta' }),
    ).rejects.toThrow('Repertório não encontrado.');
  });
});
