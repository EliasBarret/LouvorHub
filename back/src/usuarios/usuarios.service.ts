import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PerfilMembro, Prisma } from '@prisma/client';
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

  async getMembros(page = 0, size = 50, busca = '', comAusencias = false) {
    const termo = busca.trim();
    const where: Prisma.UsuarioWhereInput = {
      ...(termo && {
        OR: [
          { nome: { contains: termo, mode: 'insensitive' } },
          { email: { contains: termo, mode: 'insensitive' } },
          { funcao: { contains: termo, mode: 'insensitive' } },
          { ministerio: { contains: termo, mode: 'insensitive' } },
        ],
      }),
      ...(comAusencias && { indisponibilidades: { some: {} } }),
    };
    const [membros, total] = await this.prisma.$transaction([
      this.prisma.usuario.findMany({
        where,
        skip: page * size,
        take: size,
        orderBy: { nome: 'asc' },
        include: { membros: { include: { igreja: true } } },
      }),
      this.prisma.usuario.count({ where }),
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
      const atual = await tx.usuario.findUnique({
        where: { id: userId },
        select: { id: true, perfil: true },
      });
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
          ...(dto.perfil !== undefined && { perfil: dto.perfil }),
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

      const perfilAtualizado = dto.perfil ?? atual.perfil;
      if (perfilAtualizado === PerfilMembro.Sonoplasta) {
        const vinculos = await tx.membroIgreja.findMany({
          where: { usuarioId: userId },
          select: { igrejaId: true },
        });
        const igrejaIds = [...new Set(vinculos.map((vinculo) => vinculo.igrejaId))];

        await tx.escalacaoMusico.deleteMany({
          where: { usuarioId: userId, musicasEscaladas: { none: {} } },
        });

        const repertorios = igrejaIds.length
          ? await tx.repertorio.findMany({
              where: { igrejaId: { in: igrejaIds } },
              select: { id: true },
            })
          : [];
        if (repertorios.length > 0) {
          await tx.escalacaoMusico.createMany({
            data: repertorios.map((repertorio) => ({
              repertorioId: repertorio.id,
              usuarioId: userId,
            })),
            skipDuplicates: true,
          });
        }
      } else if (atual.perfil === PerfilMembro.Sonoplasta && dto.perfil !== undefined) {
        await tx.escalacaoMusico.deleteMany({
          where: { usuarioId: userId, musicasEscaladas: { none: {} } },
        });
      }

      const usuario = await tx.usuario.findUniqueOrThrow({
        where: { id: userId },
        include: { membros: { include: { igreja: true } } },
      });
      return this.sanitize(usuario);
    });
  }

  async deleteAdmin(userId: number, adminId: number) {
    if (userId === adminId) {
      throw new BadRequestException('Não é possível excluir a própria conta de administrador.');
    }

    return this.prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (!usuario) throw new NotFoundException('Usuário não encontrado.');

      const [musicas, repertorios, aprovacoes] = await Promise.all([
        tx.musica.count({ where: { criadoPorId: userId } }),
        tx.repertorio.count({ where: { criadorId: userId } }),
        tx.aprovacaoRepertorio.count({ where: { pastorId: userId } }),
      ]);
      const dependencias = [
        musicas > 0 ? `${musicas} música(s) criada(s)` : '',
        repertorios > 0 ? `${repertorios} repertório(s) criado(s)` : '',
        aprovacoes > 0 ? `${aprovacoes} aprovação(ões) registrada(s)` : '',
      ].filter(Boolean);

      if (dependencias.length > 0) {
        throw new ConflictException(
          `Este usuário possui ${dependencias.join(', ')}. Remova ou reassocie esses registros antes de excluí-lo.`,
        );
      }

      try {
        await tx.usuario.delete({ where: { id: userId } });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2003'
        ) {
          throw new ConflictException(
            'Não foi possível excluir: o usuário possui registros vinculados que precisam ser preservados.',
          );
        }
        throw error;
      }
      return { id: userId };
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
