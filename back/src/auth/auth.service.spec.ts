import { JwtService } from '@nestjs/jwt';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService - recuperação de senha', () => {
  const usuario = { id: 1, nome: 'Pessoa', email: 'pessoa@example.com' };
  const prisma = {
    usuario: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };
  const emailService = {
    sendPasswordResetEmail: jest.fn(),
  };
  const service = new AuthService(
    prisma as unknown as PrismaService,
    new JwtService(),
    emailService as unknown as EmailService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.usuario.findUnique.mockResolvedValue(usuario);
    prisma.usuario.update.mockResolvedValue(usuario);
    emailService.sendPasswordResetEmail.mockResolvedValue(undefined);
  });

  it('atualiza a senha somente depois do envio', async () => {
    await service.forgotPassword({ email: usuario.email });

    expect(emailService.sendPasswordResetEmail).toHaveBeenCalledWith(
      usuario.nome, usuario.email, expect.any(String),
    );
    expect(emailService.sendPasswordResetEmail.mock.invocationCallOrder[0])
      .toBeLessThan(prisma.usuario.update.mock.invocationCallOrder[0]);
    expect(prisma.usuario.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: usuario.id },
      data: expect.objectContaining({ senhaHash: expect.any(String), tokenExpiracao: expect.any(Date) }),
    }));
  });

  it('mantém a senha e a resposta genérica quando o envio falha', async () => {
    emailService.sendPasswordResetEmail.mockRejectedValue(new Error('SMTP indisponível'));
    const response = await service.forgotPassword({ email: usuario.email });

    expect(prisma.usuario.update).not.toHaveBeenCalled();
    prisma.usuario.findUnique.mockResolvedValue(null);
    const unknownResponse = await service.forgotPassword({ email: 'desconhecido@example.com' });
    expect(response.mensagem).toBe(unknownResponse.mensagem);
    expect(response.sucesso).toBe(unknownResponse.sucesso);
  });
});
