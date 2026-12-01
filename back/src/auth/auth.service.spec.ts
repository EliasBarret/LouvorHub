import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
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

describe('AuthService - login local (desenvolvimento)', () => {
  const prisma = {
    usuario: { findUnique: jest.fn() },
  };
  const jwt = { sign: jest.fn().mockReturnValue('jwt') };
  const service = new AuthService(
    prisma as unknown as PrismaService,
    jwt as unknown as JwtService,
    {} as EmailService,
  );
  const dto = { email: 'pessoa@example.com', senha: 'senha123' };
  const previousNodeEnv = process.env.NODE_ENV;
  const previousFlag = process.env.LOCAL_LOGIN_ENABLED;

  beforeEach(async () => {
    jest.clearAllMocks();
    jwt.sign.mockReturnValue('jwt');
    process.env.NODE_ENV = 'development';
    process.env.LOCAL_LOGIN_ENABLED = 'true';
    prisma.usuario.findUnique.mockResolvedValue({
      id: 1,
      nome: 'Pessoa',
      email: dto.email,
      senhaHash: await bcrypt.hash(dto.senha, 4),
    });
  });

  afterAll(() => {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousFlag === undefined) delete process.env.LOCAL_LOGIN_ENABLED;
    else process.env.LOCAL_LOGIN_ENABLED = previousFlag;
  });

  it('responde 404 sem consultar o banco quando a flag está desligada', async () => {
    delete process.env.LOCAL_LOGIN_ENABLED;
    await expect(service.login(dto)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.usuario.findUnique).not.toHaveBeenCalled();
  });

  it('responde 404 em produção mesmo com a flag ligada', async () => {
    process.env.NODE_ENV = 'production';
    await expect(service.login(dto)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.usuario.findUnique).not.toHaveBeenCalled();
  });

  it('emite JWT com senha correta e recusa senha errada quando ativo', async () => {
    const result = await service.login(dto);
    expect(result.data.token).toBe('jwt');
    expect(result.data.usuario).not.toHaveProperty('senhaHash');

    await expect(service.login({ ...dto, senha: 'errada123' }))
      .rejects.toBeInstanceOf(UnauthorizedException);
  });
});
