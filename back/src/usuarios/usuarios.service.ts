import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdatePerfilDto } from './dto/update-perfil.dto';
import { UpdateUsuarioAdminDto } from './dto/update-usuario-admin.dto';

@Injectable()
export class UsuariosService {
  constructor(private prisma: PrismaService) {}

  async getMe(userId: number) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: userId },
    });
    if (!usuario) throw new NotFoundException('Usuário não encontrado.');
    return this.sanitize(usuario);
  }

  async updateMe(userId: number, dto: UpdatePerfilDto) {
    const atual = dto.email
      ? await this.prisma.usuario.findUnique({ where: { id: userId }, select: { email: true } })
      : null;
    if (dto.email && !atual) throw new NotFoundException('Usuário não encontrado.');
    const emailAlterado = !!dto.email && dto.email !== atual?.email;
    const usuario = await this.prisma.usuario.update({
      where: { id: userId, ...(atual && { email: atual.email }) },
      data: {
        ...(dto.nome && { nome: dto.nome }),
        ...(dto.email && { email: dto.email }),
        ...(emailAlterado && { emailVerificado: false, tokenVerificacao: null }),
        ...(dto.funcao !== undefined && { funcao: dto.funcao }),
        ...(dto.ministerio !== undefined && { ministerio: dto.ministerio }),
        ...(dto.avatar !== undefined && { avatar: dto.avatar }),
        ...(dto.instrumentos && { instrumentos: dto.instrumentos }),
        ...(dto.dataMembro && { dataMembro: new Date(dto.dataMembro) }),
      },
    });
    return this.sanitize(usuario);
  }

  async getMembros(page = 0, size = 50) {
    const [membros, total] = await this.prisma.$transaction([
      this.prisma.usuario.findMany({
        skip: page * size,
        take: size,
        orderBy: { nome: 'asc' },
        include: { membros: { include: { igreja: true } } },
      }),
      this.prisma.usuario.count(),
    ]);
    return {
      conteudo: membros.map((u) => this.sanitize(u)),
      total,
      pagina: page,
      tamanhoPagina: size,
    };
  }

  async updateAdmin(userId: number, dto: UpdateUsuarioAdminDto) {
    const churchLinks = dto.igrejas;
    if (churchLinks) {
      const igrejaIds = churchLinks.map((membro) => membro.igrejaId);
      if (new Set(igrejaIds).size !== igrejaIds.length) {
        throw new BadRequestException('Não é possível vincular a mesma igreja mais de uma vez.');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const atual = await tx.usuario.findUnique({ where: { id: userId }, select: { id: true } });
      if (!atual) throw new NotFoundException('Usuário não encontrado.');

      if (churchLinks !== undefined) {
        const igrejaIds = churchLinks.map((membro) => membro.igrejaId);
        const igrejasExistentes = igrejaIds.length
          ? await tx.igreja.findMany({
              where: { id: { in: igrejaIds } },
              select: { id: true },
            })
          : [];
        if (igrejasExistentes.length !== igrejaIds.length) {
          throw new NotFoundException('Uma ou mais igrejas não foram encontradas.');
        }
      }

      await tx.usuario.update({
        where: { id: userId },
        data: {
          ...(dto.funcao !== undefined && { funcao: dto.funcao }),
          ...(dto.ministerio !== undefined && { ministerio: dto.ministerio }),
          ...(dto.instrumentos !== undefined && { instrumentos: dto.instrumentos }),
        },
      });

      if (churchLinks !== undefined) {
        const igrejaIds = churchLinks.map((membro) => membro.igrejaId);
        await tx.membroIgreja.deleteMany({
          where: {
            usuarioId: userId,
            ...(igrejaIds.length > 0 && { igrejaId: { notIn: igrejaIds } }),
          },
        });
        await Promise.all(churchLinks.map((membro) =>
          tx.membroIgreja.upsert({
            where: {
              usuarioId_igrejaId: { usuarioId: userId, igrejaId: membro.igrejaId },
            },
            create: {
              usuarioId: userId,
              igrejaId: membro.igrejaId,
              perfil: membro.perfil,
            },
            update: { perfil: membro.perfil },
          }),
        ));
      }

      const usuario = await tx.usuario.findUniqueOrThrow({
        where: { id: userId },
        include: { membros: { include: { igreja: true } } },
      });
      return this.sanitize(usuario);
    });
  }

  async getById(id: number) {
    const usuario = await this.prisma.usuario.findUnique({ where: { id } });
    if (!usuario) throw new NotFoundException('Usuário não encontrado.');
    return this.sanitize(usuario);
  }

  async getPerfilStats(userId: number) {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const [cultosParticipados, musicasConfirmadas, repertorios] = await Promise.all([
      this.prisma.escalacaoMusico.count({
        where: {
          usuarioId: userId,
          repertorio: { dataCulto: { lt: today } },
        },
      }),
      this.prisma.confirmacaoMusica.count({
        where: {
          status: 'conhece',
          musicaEscalada: { escalacao: { usuarioId: userId } },
        },
      }),
      this.prisma.repertorio.count({
        where: { criadorId: userId },
      }),
    ]);

    return { cultosParticipados, musicasConfirmadas, repertorios };
  }

  private sanitize(usuario: any) {
    const rest = { ...usuario };
    delete rest.senhaHash;
    delete rest.googleId;
    delete rest.tokenVerificacao;
    delete rest.tokenRedefinicaoSenha;
    delete rest.tokenExpiracao;
    const primeiroNome = rest.nome?.split(' ')[0] ?? '';
    const iniciais = rest.nome
      ?.split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p: string) => p[0].toUpperCase())
      .join('') ?? '';
    return { ...rest, primeiroNome, iniciais };
  }
}
