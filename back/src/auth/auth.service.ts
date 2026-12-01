import {
  Injectable,
  Logger,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  NotFoundException,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OAuth2Client, TokenPayload } from 'google-auth-library';
import { Prisma, Usuario } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { GoogleLoginDto } from './dto/google-login.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly googleClient = new OAuth2Client();

  get googleClientId(): string | null {
    return process.env.GOOGLE_CLIENT_ID?.trim() || null;
  }

  get localLoginEnabled(): boolean {
    return process.env.NODE_ENV !== 'production' && process.env.LOCAL_LOGIN_ENABLED === 'true';
  }

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private emailService: EmailService,
  ) {}

  async register(dto: RegisterDto) {
    const exists = await this.prisma.usuario.findUnique({
      where: { email: dto.email },
    });
    if (exists) {
      throw new ConflictException('Este e-mail já está em uso.');
    }

    const senhaHash = await bcrypt.hash(dto.senha, 10);
    const tokenVerificacao = crypto.randomBytes(32).toString('hex');
    const tokenExpiracao = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

    const usuario = await this.prisma.usuario.create({
      data: {
        nome: dto.nome,
        email: dto.email,
        senhaHash,
        funcao: dto.funcao ?? '',
        ministerio: dto.ministerio ?? '',
        avatar: dto.avatar ?? null,
        tokenVerificacao,
        tokenExpiracao,
        emailVerificado: false,
      },
    });

    await this.emailService.sendVerificationEmail(usuario.nome, usuario.email, tokenVerificacao);

    return {
      data: { usuario: this.sanitize(usuario) },
      sucesso: true,
      mensagem: 'Cadastro realizado! Verifique seu e-mail para ativar a conta.',
      timestamp: new Date().toISOString(),
    };
  }

  async login(dto: LoginDto) {
    if (!this.localLoginEnabled) throw new NotFoundException();

    const usuario = await this.prisma.usuario.findUnique({
      where: { email: dto.email },
    });
    if (!usuario) {
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    }

    const valid = await bcrypt.compare(dto.senha, usuario.senhaHash);
    if (!valid) {
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    }

    const token = this.generateToken(usuario.id, usuario.email);
    return {
      data: { usuario: this.sanitize(usuario), token },
      sucesso: true,
      mensagem: 'Login realizado com sucesso.',
      timestamp: new Date().toISOString(),
    };
  }

  async googleLogin(dto: GoogleLoginDto) {
    const clientId = this.googleClientId;
    if (!clientId) {
      throw new ServiceUnavailableException('Login Google não configurado.');
    }

    let payload: TokenPayload | undefined;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: dto.credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch (error) {
      this.logger.warn(`Falha ao verificar credencial Google: ${error instanceof Error ? error.name : 'erro desconhecido'}`);
      throw new UnauthorizedException('Não foi possível verificar a credencial Google.');
    }
    if (!payload?.sub || !payload.email || !payload.email_verified) {
      throw new UnauthorizedException('A conta Google precisa ter um e-mail verificado.');
    }
    const avatarGoogle = payload.picture?.startsWith('https://')
      ? payload.picture
      : null;

    let usuario = await this.prisma.usuario.findUnique({ where: { googleId: payload.sub } });
    if (!usuario) {
      const email = payload.email.toLowerCase();
      const matches = await this.prisma.usuario.findMany({
        where: { email: { equals: email, mode: 'insensitive' } },
        take: 2,
      });
      if (matches.length > 1) {
        throw new ConflictException('Há mais de uma conta com este e-mail. Entre em contato com o suporte.');
      }
      usuario = matches[0] ?? null;
      if (usuario) {
        if (usuario.googleId) {
          throw new ConflictException('Este e-mail já está vinculado a outra conta Google.');
        }
        const googleAutoridade = email.endsWith('@gmail.com') ||
          (!!payload.hd && email.endsWith(`@${payload.hd.toLowerCase()}`));
        if (!googleAutoridade || !usuario.emailVerificado) {
          if (!dto.senha) {
            throw new HttpException('Confirme a senha da conta existente para vincular o Google.', HttpStatus.PRECONDITION_REQUIRED);
          }
          if (!(await bcrypt.compare(dto.senha, usuario.senhaHash))) {
            throw new UnauthorizedException('Senha da conta existente incorreta.');
          }
        }
        try {
          const result = await this.prisma.usuario.updateMany({
            where: {
              id: usuario.id, googleId: null, email: usuario.email,
              senhaHash: usuario.senhaHash, emailVerificado: usuario.emailVerificado,
              avatar: usuario.avatar,
            },
            data: {
              googleId: payload.sub,
              emailVerificado: true,
              tokenVerificacao: null,
              ...(!usuario.avatar && avatarGoogle ? { avatar: avatarGoogle } : {}),
            },
          });
          if (result.count !== 1) {
            throw new ConflictException('Não foi possível vincular esta conta Google. Tente novamente.');
          }
          usuario = await this.prisma.usuario.findUniqueOrThrow({ where: { id: usuario.id } });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            throw new ConflictException('Esta conta Google já está vinculada.');
          }
          throw error;
        }
      } else {
        const senhaHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
        try {
          usuario = await this.prisma.usuario.create({
            data: {
              nome: payload.name?.trim() || email,
              email,
              googleId: payload.sub,
              senhaHash,
              emailVerificado: true,
              avatar: avatarGoogle,
            },
          });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            throw new ConflictException('A conta foi alterada durante o login. Tente novamente.');
          }
          throw error;
        }
      }
    } else if (!usuario.avatar && avatarGoogle) {
      const updated = await this.prisma.usuario.updateMany({
        where: { id: usuario.id, avatar: null },
        data: { avatar: avatarGoogle },
      });
      usuario = updated.count === 1
        ? { ...usuario, avatar: avatarGoogle }
        : await this.prisma.usuario.findUniqueOrThrow({
          where: { id: usuario.id },
        });
    }
    return {
      data: { usuario: this.sanitize(usuario), token: this.generateToken(usuario.id, usuario.email) },
      sucesso: true,
      mensagem: 'Login realizado com sucesso.',
      timestamp: new Date().toISOString(),
    };
  }

  async changePassword(userId: number, dto: ChangePasswordDto) {
    const usuario = await this.prisma.usuario.findUnique({ where: { id: userId } });
    if (!usuario) throw new UnauthorizedException('Usuário não encontrado.');

    const valid = await bcrypt.compare(dto.senhaAtual, usuario.senhaHash);
    if (!valid) throw new UnauthorizedException('Senha atual incorreta.');

    const senhaHash = await bcrypt.hash(dto.novaSenha, 10);
    await this.prisma.usuario.update({ where: { id: userId }, data: { senhaHash } });

    return {
      data: null,
      sucesso: true,
      mensagem: 'Senha alterada com sucesso.',
      timestamp: new Date().toISOString(),
    };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const usuario = await this.prisma.usuario.findUnique({ where: { email: dto.email } });
    const response = {
      data: null,
      sucesso: true,
      mensagem: 'Se este e-mail estiver cadastrado, você receberá a senha provisória em breve.',
      timestamp: new Date().toISOString(),
    };
    // Keep the response identical for unknown accounts and delivery failures.
    if (!usuario) return response;

    const senhaProvisoria = crypto.randomBytes(4).toString('hex');
    const senhaHash = await bcrypt.hash(senhaProvisoria, 10);
    const tokenExpiracao = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2h

    try {
      await this.emailService.sendPasswordResetEmail(usuario.nome, usuario.email, senhaProvisoria);
    } catch {
      this.logger.error('Falha no envio da senha provisória; a senha atual não foi alterada.');
      return response;
    }

    await this.prisma.usuario.update({
      where: { id: usuario.id },
      data: { senhaHash, tokenExpiracao },
    });

    return response;
  }

  async verifyEmail(token: string) {
    if (!token) throw new BadRequestException('Token inválido.');

    const usuario = await this.prisma.usuario.findFirst({
      where: { tokenVerificacao: token },
    });

    if (!usuario) {
      throw new BadRequestException('Token de verificação inválido ou já utilizado.');
    }

    if (usuario.tokenExpiracao && usuario.tokenExpiracao < new Date()) {
      throw new BadRequestException('Token de verificação expirado. Solicite um novo e-mail de confirmação.');
    }

    const updated = await this.prisma.usuario.updateMany({
      where: { id: usuario.id, email: usuario.email, tokenVerificacao: token },
      data: {
        emailVerificado: true,
        tokenVerificacao: null,
        tokenExpiracao: null,
      },
    });
    if (updated.count !== 1) {
      throw new BadRequestException('Token de verificação inválido ou já utilizado.');
    }

    const jwtToken = this.generateToken(usuario.id, usuario.email);
    return {
      data: { usuario: this.sanitize({ ...usuario, emailVerificado: true }), token: jwtToken },
      sucesso: true,
      mensagem: 'E-mail confirmado com sucesso! Bem-vindo ao RecPlay.',
      timestamp: new Date().toISOString(),
    };
  }

  async resendVerification(email: string) {
    const usuario = await this.prisma.usuario.findUnique({ where: { email } });

    if (!usuario || usuario.emailVerificado) {
      return {
        data: null,
        sucesso: true,
        mensagem: 'Se o e-mail estiver pendente de verificação, um novo link será enviado.',
        timestamp: new Date().toISOString(),
      };
    }

    const tokenVerificacao = crypto.randomBytes(32).toString('hex');
    const tokenExpiracao = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const updated = await this.prisma.usuario.updateMany({
      where: { id: usuario.id, email: usuario.email, emailVerificado: false },
      data: { tokenVerificacao, tokenExpiracao },
    });
    if (updated.count !== 1) {
      throw new ConflictException('A conta foi alterada. Solicite novamente a verificação.');
    }

    await this.emailService.sendVerificationEmail(usuario.nome, usuario.email, tokenVerificacao);

    return {
      data: null,
      sucesso: true,
      mensagem: 'Se o e-mail estiver pendente de verificação, um novo link será enviado.',
      timestamp: new Date().toISOString(),
    };
  }

  private generateToken(id: number, email: string) {
    return this.jwtService.sign({ sub: id, email });
  }

  private sanitize(usuario: Usuario) {
    const { senhaHash: _, googleId: _g, tokenVerificacao: _t, tokenRedefinicaoSenha: _r, tokenExpiracao: _e, ...rest } = usuario;
    return rest;
  }
}
