import { PrismaService } from '../prisma/prisma.service';
import { UsuariosService } from './usuarios.service';
import { BadRequestException } from '@nestjs/common';

describe('UsuariosService - alteração de e-mail', () => {
  const prisma = {
    usuario: { findUnique: jest.fn(), update: jest.fn() },
  };
  const service = new UsuariosService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.usuario.findUnique.mockResolvedValue({ email: 'antigo@example.com' });
    prisma.usuario.update.mockResolvedValue({ nome: 'Pessoa', email: 'novo@example.com' });
  });

  it('invalida a verificação e o token antigos ao alterar o endereço', async () => {
    await service.updateMe(1, { email: 'novo@example.com' });
    expect(prisma.usuario.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 1, email: 'antigo@example.com' },
      data: expect.objectContaining({ emailVerificado: false, tokenVerificacao: null }),
    }));
  });

  it('preserva a verificação quando o endereço não muda', async () => {
    await service.updateMe(1, { email: 'antigo@example.com' });
    expect(prisma.usuario.update.mock.calls[0][0].data).not.toHaveProperty('emailVerificado');
  });
});

describe('UsuariosService - gestão administrativa', () => {
  const tx = {
    usuario: {
      findUnique: jest.fn(),
      update: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    igreja: { findMany: jest.fn() },
    membroIgreja: {
      deleteMany: jest.fn(),
      upsert: jest.fn(),
    },
  };
  const prisma = {
    $transaction: jest.fn((callback: (client: typeof tx) => unknown) => callback(tx)),
  };
  const service = new UsuariosService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((callback: (client: typeof tx) => unknown) => callback(tx));
    tx.usuario.findUnique.mockResolvedValue({ id: 2 });
    tx.igreja.findMany.mockResolvedValue([{ id: 5 }]);
    tx.usuario.update.mockResolvedValue({});
    tx.membroIgreja.deleteMany.mockResolvedValue({ count: 0 });
    tx.membroIgreja.upsert.mockResolvedValue({});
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
      data: { funcao: 'Vocalista', ministerio: 'Louvor', instrumentos: ['Voz'] },
    });
    expect(tx.membroIgreja.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { usuarioId_igrejaId: { usuarioId: 2, igrejaId: 5 } },
      create: { usuarioId: 2, igrejaId: 5, perfil: 'Cantor' },
      update: { perfil: 'Cantor' },
    }));
    expect(usuario).not.toHaveProperty('senhaHash');
    expect(usuario).not.toHaveProperty('tokenVerificacao');
    expect(usuario).not.toHaveProperty('tokenRedefinicaoSenha');
    expect(usuario).not.toHaveProperty('tokenExpiracao');
  });

  it('rejeita vínculos duplicados antes de iniciar a transação', async () => {
    await expect(service.updateAdmin(2, {
      igrejas: [
        { igrejaId: 5, perfil: 'Musico' },
        { igrejaId: 5, perfil: 'Cantor' },
      ],
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
