import { PrismaService } from '../prisma/prisma.service';
import { IgrejasService } from './igrejas.service';

describe('IgrejasService - Sonoplasta', () => {
  const tx = {
    membroIgreja: {
      findUnique: jest.fn(),
      create: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      delete: jest.fn(),
    },
    usuario: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    repertorio: { findMany: jest.fn() },
    escalacaoMusico: {
      createMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };
  const prisma = {
    igreja: { findUnique: jest.fn() },
    membroIgreja: { findUnique: jest.fn() },
    $transaction: jest.fn((callback: (client: typeof tx) => unknown) =>
      callback(tx),
    ),
  };
  const service = new IgrejasService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(
      (callback: (client: typeof tx) => unknown) => callback(tx),
    );
    prisma.igreja.findUnique.mockResolvedValue({ id: 5 });
    tx.membroIgreja.findUnique.mockResolvedValue(null);
    tx.membroIgreja.create.mockResolvedValue({ id: 8 });
    tx.usuario.findUnique.mockResolvedValue({ perfil: 'Musico' });
    tx.usuario.update.mockResolvedValue({});
    tx.repertorio.findMany.mockResolvedValue([{ id: 10 }, { id: 11 }]);
    tx.escalacaoMusico.createMany.mockResolvedValue({ count: 0 });
    tx.escalacaoMusico.deleteMany.mockResolvedValue({ count: 0 });
  });

  it('associa o perfil Sonoplasta à igreja e escala repertórios existentes', async () => {
    await service.addMembro(5, { usuarioId: 2, perfil: 'Sonoplasta' });

    expect(tx.usuario.update).toHaveBeenCalledWith({
      where: { id: 2 },
      data: { perfil: 'Sonoplasta' },
    });
    expect(tx.repertorio.findMany).toHaveBeenCalledWith({
      where: { igrejaId: 5 },
      select: { id: true },
    });
    expect(tx.escalacaoMusico.createMany).toHaveBeenCalledWith({
      data: [
        { repertorioId: 10, usuarioId: 2 },
        { repertorioId: 11, usuarioId: 2 },
      ],
      skipDuplicates: true,
    });
  });

  it('remove a escalação automática vazia ao desvincular da igreja', async () => {
    tx.membroIgreja.findUnique.mockResolvedValue({
      id: 8,
      usuarioId: 2,
      igrejaId: 5,
    });
    tx.usuario.findUnique.mockResolvedValue({ perfil: 'Sonoplasta' });

    await service.removeMembro(8);

    expect(tx.escalacaoMusico.deleteMany).toHaveBeenCalledWith({
      where: {
        usuarioId: 2,
        repertorio: { igrejaId: 5 },
        musicasEscaladas: { none: {} },
      },
    });
  });
});
