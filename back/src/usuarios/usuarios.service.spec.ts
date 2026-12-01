import { PrismaService } from '../prisma/prisma.service';
import { UsuariosService } from './usuarios.service';
import { BadRequestException, ConflictException } from '@nestjs/common';

describe('UsuariosService - alteração de e-mail', () => {
  const prisma = {
    usuario: { findUnique: jest.fn(), update: jest.fn() },
  };
  const service = new UsuariosService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.usuario.findUnique.mockResolvedValue({
      email: 'antigo@example.com',
    });
    prisma.usuario.update.mockResolvedValue({
      nome: 'Pessoa',
      email: 'novo@example.com',
    });
  });

  it('invalida a verificação e o token antigos ao alterar o endereço', async () => {
    await service.updateMe(1, { email: 'novo@example.com' });
    expect(prisma.usuario.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, email: 'antigo@example.com' },
        data: expect.objectContaining({
          emailVerificado: false,
          tokenVerificacao: null,
        }),
      }),
    );
  });

  it('preserva a verificação quando o endereço não muda', async () => {
    await service.updateMe(1, { email: 'antigo@example.com' });
    expect(prisma.usuario.update.mock.calls[0][0].data).not.toHaveProperty(
      'emailVerificado',
    );
  });
});

describe('UsuariosService - listagem administrativa', () => {
  const prisma = {
    usuario: { findMany: jest.fn(), count: jest.fn() },
    $transaction: (consultas: Promise<unknown>[]) => Promise.all(consultas),
  };
  const service = new UsuariosService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.usuario.findMany.mockResolvedValue([{ id: 2, nome: 'Ana' }]);
    prisma.usuario.count.mockResolvedValue(3);
  });

  it('combina a busca com qualquer ausência registrada antes de paginar e contar', async () => {
    const resultado = await service.getMembros(1, 2, ' Ana ', true);

    const where = {
      OR: expect.arrayContaining([
        { nome: { contains: 'Ana', mode: 'insensitive' } },
      ]),
      indisponibilidades: { some: {} },
    };
    expect(prisma.usuario.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where,
        skip: 2,
        take: 2,
        include: { membros: { include: { igreja: true } } },
      }),
    );
    expect(prisma.usuario.count).toHaveBeenCalledWith({ where });
    expect(resultado).toEqual({
      conteudo: [{ id: 2, nome: 'Ana', primeiroNome: 'Ana', iniciais: 'A' }],
      total: 3,
      pagina: 1,
      tamanhoPagina: 2,
    });
  });

  it('não restringe a listagem padrão a quem tem ausências', async () => {
    await service.getMembros();

    expect(prisma.usuario.count).toHaveBeenCalledWith({ where: {} });
  });
});

describe('UsuariosService - gestão administrativa', () => {
  const tx = {
    usuario: {
      findUnique: jest.fn(),
      update: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      delete: jest.fn(),
    },
    igreja: { findMany: jest.fn() },
    membroIgreja: {
      deleteMany: jest.fn(),
      upsert: jest.fn(),
      findMany: jest.fn(),
    },
    repertorio: { findMany: jest.fn(), count: jest.fn() },
    escalacaoMusico: { createMany: jest.fn(), deleteMany: jest.fn() },
    musica: { count: jest.fn() },
    aprovacaoRepertorio: { count: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn((callback: (client: typeof tx) => unknown) =>
      callback(tx),
    ),
  };
  const service = new UsuariosService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(
      (callback: (client: typeof tx) => unknown) => callback(tx),
    );
    tx.usuario.findUnique.mockResolvedValue({ id: 2 });
    tx.repertorio.findMany.mockResolvedValue([]);
    tx.escalacaoMusico.createMany.mockResolvedValue({ count: 0 });
    tx.escalacaoMusico.deleteMany.mockResolvedValue({ count: 0 });
    tx.igreja.findMany.mockResolvedValue([{ id: 5 }]);
    tx.usuario.update.mockResolvedValue({});
    tx.usuario.delete.mockResolvedValue({ id: 2 });
    tx.membroIgreja.deleteMany.mockResolvedValue({ count: 0 });
    tx.membroIgreja.upsert.mockResolvedValue({});
    tx.membroIgreja.findMany.mockResolvedValue([]);
    tx.musica.count.mockResolvedValue(0);
    tx.repertorio.count.mockResolvedValue(0);
    tx.aprovacaoRepertorio.count.mockResolvedValue(0);
    tx.usuario.findUniqueOrThrow.mockResolvedValue({
      id: 2,
      nome: 'Pessoa Exemplo',
      senhaHash: 'secret',
      tokenVerificacao: 'verification-token',
      tokenRedefinicaoSenha: 'reset-token',
      tokenExpiracao: new Date(),
      membros: [],
    });
  });

  it('atualiza dados, sincroniza vínculos e não retorna credenciais ou tokens', async () => {
    const usuario = await service.updateAdmin(2, {
      funcao: 'Vocalista',
      ministerio: 'Louvor',
      instrumentos: ['Voz'],
      igrejas: [{ igrejaId: 5, perfil: 'Cantor' }],
    });

    expect(tx.usuario.update).toHaveBeenCalledWith({
      where: { id: 2 },
      data: {
        funcao: 'Vocalista',
        ministerio: 'Louvor',
        instrumentos: ['Voz'],
      },
    });
    expect(tx.membroIgreja.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { usuarioId_igrejaId: { usuarioId: 2, igrejaId: 5 } },
        create: { usuarioId: 2, igrejaId: 5, perfil: 'Cantor' },
        update: { perfil: 'Cantor' },
      }),
    );
    expect(usuario).not.toHaveProperty('senhaHash');
    expect(usuario).not.toHaveProperty('tokenVerificacao');
    expect(usuario).not.toHaveProperty('tokenRedefinicaoSenha');
    expect(usuario).not.toHaveProperty('tokenExpiracao');
  });

  it('rejeita vínculos duplicados antes de iniciar a transação', async () => {
    await expect(
      service.updateAdmin(2, {
        igrejas: [
          { igrejaId: 5, perfil: 'Musico' },
          { igrejaId: 5, perfil: 'Cantor' },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('impede o administrador de excluir a própria conta', async () => {
    await expect(service.deleteAdmin(2, 2)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('preserva exclusão de músicas, repertórios e aprovações vinculados', async () => {
    tx.musica.count.mockResolvedValue(1);

    await expect(service.deleteAdmin(2, 1)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tx.usuario.delete).not.toHaveBeenCalled();
  });

  it('exclui contas sem registros que precisem ser preservados', async () => {
    await expect(service.deleteAdmin(2, 1)).resolves.toEqual({ id: 2 });
    expect(tx.usuario.delete).toHaveBeenCalledWith({ where: { id: 2 } });
  });

  it('escala automaticamente um sonoplasta nos repertórios existentes', async () => {
    tx.usuario.findUnique.mockResolvedValue({ id: 2, perfil: 'Musico' });
    tx.membroIgreja.findMany.mockResolvedValue([{ igrejaId: 5 }]);
    tx.repertorio.findMany.mockResolvedValue([{ id: 10 }, { id: 11 }]);

    await service.updateAdmin(2, { perfil: 'Sonoplasta' });

    expect(tx.repertorio.findMany).toHaveBeenCalledWith({
      where: { igrejaId: { in: [5] } },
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
});
