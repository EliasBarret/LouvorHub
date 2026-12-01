import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { LoginTicket, OAuth2Client, TokenPayload } from 'google-auth-library';
import * as bcrypt from 'bcrypt';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('Login Google', () => {
  const prisma = {
    usuario: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
    },
  };
  const jwt = { sign: jest.fn().mockReturnValue('jwt') };
  const service = new AuthService(
    prisma as unknown as PrismaService,
    jwt as unknown as JwtService,
    {} as EmailService,
  );
  const previousClientId = process.env.GOOGLE_CLIENT_ID;
  const verify = jest.spyOn(OAuth2Client.prototype, 'verifyIdToken');
  const payload: TokenPayload = {
    iss: 'https://accounts.google.com', aud: 'client-id', sub: 'google-123',
    exp: 9999999999, iat: 1, email: 'pessoa@gmail.com', email_verified: true, name: 'Pessoa',
    picture: 'https://lh3.googleusercontent.com/avatar.jpg',
  };
  const user = {
    id: 1, nome: 'Pessoa', email: 'pessoa@gmail.com', googleId: null,
    senhaHash: '', emailVerificado: true, tokenVerificacao: null, avatar: null,
  };

  function credential(data: TokenPayload) {
    verify.mockResolvedValue({ getPayload: () => data } as LoginTicket);
  }

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.GOOGLE_CLIENT_ID = 'client-id';
    credential(payload);
    prisma.usuario.findUnique.mockResolvedValue(null);
    prisma.usuario.findMany.mockResolvedValue([]);
    prisma.usuario.create.mockImplementation(({ data }) => ({ ...user, ...data }));
    prisma.usuario.updateMany.mockResolvedValue({ count: 1 });
    prisma.usuario.findUniqueOrThrow.mockResolvedValue({
      ...user,
      googleId: payload.sub,
      emailVerificado: true,
      avatar: payload.picture,
    });
  });

  afterAll(() => {
    if (previousClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = previousClientId;
    verify.mockRestore();
  });

  it('valida a credencial e cria conta verificada sem expor segredos', async () => {
    const result = await service.googleLogin({ credential: 'credencial' });
    expect(verify).toHaveBeenCalledWith({ idToken: 'credencial', audience: 'client-id' });
    expect(prisma.usuario.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        email: payload.email,
        googleId: payload.sub,
        emailVerificado: true,
        avatar: payload.picture,
      }),
    });
    expect(result.data.token).toBe('jwt');
    expect(result.data.usuario).not.toHaveProperty('senhaHash');
    expect(result.data.usuario).not.toHaveProperty('googleId');
  });

  it('rejeita credencial inválida ou e-mail não verificado', async () => {
    verify.mockRejectedValueOnce(new Error('inválido'));
    await expect(service.googleLogin({ credential: 'inválido' })).rejects.toBeInstanceOf(UnauthorizedException);
    credential({ ...payload, email_verified: false });
    await expect(service.googleLogin({ credential: 'credencial' })).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.usuario.create).not.toHaveBeenCalled();
  });

  it('usa o identificador Google estável mesmo quando o e-mail muda', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ ...user, googleId: payload.sub });
    const result = await service.googleLogin({ credential: 'credencial' });
    expect(result.data.usuario.id).toBe(user.id);
    expect(result.data.usuario.avatar).toBe(payload.picture);
    expect(prisma.usuario.updateMany).toHaveBeenCalledWith({
      where: { id: user.id, avatar: null },
      data: { avatar: payload.picture },
    });
    expect(prisma.usuario.findMany).not.toHaveBeenCalled();
  });

  it('preserva a foto personalizada já definida pelo usuário', async () => {
    const avatarPersonalizado = 'data:image/jpeg;base64,abc';
    prisma.usuario.findUnique.mockResolvedValue({
      ...user, googleId: payload.sub, avatar: avatarPersonalizado,
    });

    const result = await service.googleLogin({ credential: 'credencial' });

    expect(result.data.usuario.avatar).toBe(avatarPersonalizado);
    expect(prisma.usuario.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    { email: 'pessoa@gmail.com' },
    { email: 'pessoa@empresa.com', hd: 'empresa.com' },
  ])('vincula automaticamente quando Google é autoridade: $email', async (identity) => {
    credential({ ...payload, ...identity });
    prisma.usuario.findMany.mockResolvedValue([{ ...user, email: identity.email }]);
    await service.googleLogin({ credential: 'credencial' });
    expect(prisma.usuario.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        googleId: payload.sub,
        emailVerificado: true,
        avatar: payload.picture,
      }),
    }));
  });

  it('exige e verifica a senha antes de vincular e-mail de terceiro', async () => {
    const senhaHash = await bcrypt.hash('senha-correta', 4);
    credential({ ...payload, email: 'pessoa@example.com' });
    prisma.usuario.findMany.mockResolvedValue([{ ...user, email: 'pessoa@example.com', senhaHash }]);
    await expect(service.googleLogin({ credential: 'credencial' })).rejects.toMatchObject({ status: 428 });
    await expect(service.googleLogin({ credential: 'credencial', senha: 'incorreta' })).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.usuario.updateMany).not.toHaveBeenCalled();
    await service.googleLogin({ credential: 'credencial', senha: 'senha-correta' });
    expect(prisma.usuario.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ googleId: null, senhaHash }),
    }));
  });

  it('exige senha mesmo para Gmail quando a conta existente não verificou o e-mail', async () => {
    prisma.usuario.findMany.mockResolvedValue([{ ...user, emailVerificado: false }]);
    await expect(service.googleLogin({ credential: 'credencial' })).rejects.toMatchObject({ status: 428 });
    expect(prisma.usuario.updateMany).not.toHaveBeenCalled();
  });

  it('recusa contas ambíguas, já vinculadas ou alteradas durante a vinculação', async () => {
    prisma.usuario.findMany.mockResolvedValueOnce([user, user]);
    await expect(service.googleLogin({ credential: 'credencial' })).rejects.toMatchObject({ status: 409 });
    prisma.usuario.findMany.mockResolvedValueOnce([{ ...user, googleId: 'outra-conta' }]);
    await expect(service.googleLogin({ credential: 'credencial' })).rejects.toMatchObject({ status: 409 });
    prisma.usuario.findMany.mockResolvedValueOnce([user]);
    prisma.usuario.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.googleLogin({ credential: 'credencial' })).rejects.toMatchObject({ status: 409 });
  });

  it('não permite login quando a integração está desativada', async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    await expect(service.googleLogin({ credential: 'credencial' })).rejects.toMatchObject({ status: 503 });
    expect(verify).not.toHaveBeenCalled();
  });

  it('não confirma um token invalidado após mudança de e-mail', async () => {
    prisma.usuario.findFirst.mockResolvedValue({ ...user, tokenVerificacao: 'token', tokenExpiracao: null });
    prisma.usuario.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.verifyEmail('token')).rejects.toMatchObject({ status: 400 });
    expect(prisma.usuario.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: user.id, email: user.email, tokenVerificacao: 'token' },
    }));
  });

  it('confirma e-mail quando o token ainda pertence à conta', async () => {
    prisma.usuario.findFirst.mockResolvedValue({ ...user, emailVerificado: false, tokenVerificacao: 'token', tokenExpiracao: null });
    const result = await service.verifyEmail('token');
    expect(result.data.usuario.emailVerificado).toBe(true);
    expect(result.data.token).toBe('jwt');
    expect(prisma.usuario.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: user.id, email: user.email, tokenVerificacao: 'token' },
    }));
  });
});
