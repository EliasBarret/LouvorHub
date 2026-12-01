import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificacoesService } from '../notificacoes/notificacoes.service';
import { EscalacoesService } from './escalacoes.service';

describe('EscalacoesService - sonoplastas', () => {
  const prisma = {
    usuario: { findUnique: jest.fn() },
    membroIgreja: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    repertorio: { findUnique: jest.fn() },
    escalacaoMusico: {
      findUnique: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      findMany: jest.fn(),
    },
  };
  const notificacoes = {} as NotificacoesService;
  const service = new EscalacoesService(
    prisma as unknown as PrismaService,
    notificacoes,
  );

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('rejeita escalação manual de sonoplasta', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ perfil: 'Sonoplasta' });

    await expect(
      service.escalar({
        repertorioId: 20,
        usuarioId: 4,
        musicasEscaladas: [],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.escalacaoMusico.create).not.toHaveBeenCalled();
  });

  it('impede remover a escalação automática de sonoplasta', async () => {
    prisma.escalacaoMusico.findUnique.mockResolvedValue({
      id: 7,
      usuario: { perfil: 'Sonoplasta' },
    });

    await expect(service.remover(7)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(prisma.escalacaoMusico.delete).not.toHaveBeenCalled();
  });

  it('limita as escalações do sonoplasta às igrejas vinculadas', async () => {
    prisma.membroIgreja.findMany.mockResolvedValue([{ igrejaId: 5 }]);
    prisma.escalacaoMusico.findMany.mockResolvedValue([]);

    await service.getMinhasEscalacoes(4, 'Sonoplasta');

    expect(prisma.escalacaoMusico.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          usuarioId: 4,
          repertorio: expect.objectContaining({
            igrejaId: { in: [5] },
          }),
        }),
      }),
    );
  });

  it('bloqueia detalhes de escalações de outras igrejas', async () => {
    prisma.repertorio.findUnique.mockResolvedValue({ igrejaId: 6 });
    prisma.membroIgreja.findUnique.mockResolvedValue(null);

    await expect(service.getDetalhe(20, 4, 'Sonoplasta')).rejects.toThrow(
      'Repertório não encontrado.',
    );
    expect(prisma.escalacaoMusico.findUnique).not.toHaveBeenCalled();
  });

  it('omite sonoplastas da visão de confirmações musicais', async () => {
    prisma.escalacaoMusico.findMany.mockResolvedValue([
      {
        usuario: { id: 4, nome: 'Técnico', perfil: 'Sonoplasta' },
        musicasEscaladas: [],
      },
      {
        usuario: { id: 8, nome: 'Músico', perfil: 'Musico' },
        musicasEscaladas: [],
      },
    ]);

    await expect(service.getConfirmacoesRepertorio(20)).resolves.toMatchObject({
      totalMusicos: 1,
      porMusico: [{ usuario: { id: 8, nome: 'Músico' } }],
    });
  });
});
