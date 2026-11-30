import { PrismaService } from '../prisma/prisma.service';
import { UsuariosService } from './usuarios.service';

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
