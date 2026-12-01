import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateIgrejaDto, UpdateIgrejaDto } from './dto/create-igreja.dto';
import { AddMembroDto } from './dto/add-membro.dto';
import { PerfilMembro } from '@prisma/client';

@Injectable()
export class IgrejasService {
  constructor(private prisma: PrismaService) {}

  getAll() {
    return this.prisma.igreja.findMany({ orderBy: { nome: 'asc' } });
  }

  async getById(id: number) {
    const igreja = await this.prisma.igreja.findUnique({ where: { id } });
    if (!igreja) throw new NotFoundException('Igreja não encontrada.');
    return igreja;
  }

  create(dto: CreateIgrejaDto) {
    return this.prisma.igreja.create({ data: dto });
  }

  async update(id: number, dto: UpdateIgrejaDto) {
    await this.getById(id);
    return this.prisma.igreja.update({ where: { id }, data: dto });
  }

  async remove(id: number) {
    await this.getById(id);
    await this.prisma.igreja.delete({ where: { id } });
  }

  async getMembros(igrejaId: number) {
    await this.getById(igrejaId);
    return this.prisma.membroIgreja.findMany({
      where: { igrejaId },
      include: {
        usuario: {
          select: {
            id: true,
            nome: true,
            email: true,
            funcao: true,
            ministerio: true,
            avatar: true,
            perfil: true,
            instrumentos: true,
          },
        },
        igreja: true,
      },
    });
  }

  async getIgrejasByUsuario(usuarioId: number) {
    return this.prisma.membroIgreja.findMany({
      where: { usuarioId },
      include: { igreja: true },
    });
  }

  async addMembro(igrejaId: number, dto: AddMembroDto) {
    await this.getById(igrejaId);
    return this.prisma.$transaction(async (tx) => {
      const exists = await tx.membroIgreja.findUnique({
        where: { usuarioId_igrejaId: { usuarioId: dto.usuarioId, igrejaId } },
      });
      if (exists) throw new ConflictException('Usuário já é membro desta igreja.');

      const usuario = await tx.usuario.findUnique({
        where: { id: dto.usuarioId },
        select: { perfil: true },
      });
      if (!usuario) throw new NotFoundException('Usuário não encontrado.');

      if (dto.perfil === PerfilMembro.Sonoplasta && usuario.perfil !== PerfilMembro.Sonoplasta) {
        await tx.usuario.update({
          where: { id: dto.usuarioId },
          data: { perfil: PerfilMembro.Sonoplasta },
        });
      }

      const membro = await tx.membroIgreja.create({
        data: { igrejaId, usuarioId: dto.usuarioId, perfil: dto.perfil },
        include: { usuario: { omit: { googleId: true } }, igreja: true },
      });

      if (dto.perfil === PerfilMembro.Sonoplasta || usuario.perfil === PerfilMembro.Sonoplasta) {
        const repertorios = await tx.repertorio.findMany({
          where: { igrejaId },
          select: { id: true },
        });
        if (repertorios.length > 0) {
          await tx.escalacaoMusico.createMany({
            data: repertorios.map((repertorio) => ({
              repertorioId: repertorio.id,
              usuarioId: dto.usuarioId,
            })),
            skipDuplicates: true,
          });
        }
      }

      return membro;
    });
  }

  async removeMembro(membroId: number) {
    return this.prisma.$transaction(async (tx) => {
      const membro = await tx.membroIgreja.findUnique({
        where: { id: membroId },
      });
      if (!membro) throw new NotFoundException('Membro não encontrado.');

      const usuario = await tx.usuario.findUnique({
        where: { id: membro.usuarioId },
        select: { perfil: true },
      });
      await tx.membroIgreja.delete({ where: { id: membroId } });

      if (usuario?.perfil === PerfilMembro.Sonoplasta) {
        await tx.escalacaoMusico.deleteMany({
          where: {
            usuarioId: membro.usuarioId,
            repertorio: { igrejaId: membro.igrejaId },
            musicasEscaladas: { none: {} },
          },
        });
      }
    });
  }
}
