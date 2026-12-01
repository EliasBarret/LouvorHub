import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificacoesService } from '../notificacoes/notificacoes.service';
import { CreateEscalacaoDto } from './dto/create-escalacao.dto';
import { ConfirmacaoDto } from './dto/confirmacao.dto';
import { PerfilMembro, StatusConfirmacao } from '@prisma/client';
import { getHojeDataCulto } from '../common/utils/data-culto';

@Injectable()
export class EscalacoesService {
  constructor(
    private prisma: PrismaService,
    private notificacoes: NotificacoesService,
  ) {}

  async getMinhasEscalacoes(userId: number, perfil?: PerfilMembro) {
    const today = getHojeDataCulto();
    const igrejaIds = perfil === PerfilMembro.Sonoplasta
      ? (await this.prisma.membroIgreja.findMany({
          where: { usuarioId: userId },
          select: { igrejaId: true },
        })).map((vinculo) => vinculo.igrejaId)
      : undefined;
    const escalacoes = await this.prisma.escalacaoMusico.findMany({
      where: {
        usuarioId: userId,
        repertorio: {
          dataCulto: { gte: today },
          ...(igrejaIds !== undefined && { igrejaId: { in: igrejaIds } }),
        },
      },
      include: {
        repertorio: true,
        musicasEscaladas: {
          include: {
            musica: true,
            confirmacao: true,
          },
        },
      },
    });

    return escalacoes.map((e) => ({
      id: e.id,
      repertorioId: e.repertorioId,
      mes: new Date(e.repertorio.dataCulto)
        .toLocaleString('pt-BR', { month: 'short', timeZone: 'UTC' })
        .toUpperCase()
        .replace('.', ''),
      dia: new Date(e.repertorio.dataCulto).getUTCDate(),
      titulo: e.repertorio.tipoCulto,
      totalMusicas: e.musicasEscaladas.length,
      totalParticipacoes: e.musicasEscaladas.length,
      horario: e.repertorio.horario ?? '',
    }));
  }

  async getDetalhe(repertorioId: number, userId: number, perfil?: PerfilMembro) {
    await this.validarAcessoIgrejaSonoplasta(repertorioId, userId, perfil);
    const escalacao = await this.prisma.escalacaoMusico.findUnique({
      where: { repertorioId_usuarioId: { repertorioId, usuarioId: userId } },
      include: {
        musicasEscaladas: {
          include: {
            musica: { include: { tags: { include: { tag: true } } } },
            confirmacao: true,
          },
        },
      },
    });
    if (!escalacao) throw new NotFoundException('Você não está escalado(a) neste repertório.');

    const repertorio = await this.prisma.repertorio.findUnique({
      where: { id: repertorioId },
      include: {
        musicas: { include: { musica: true } },
        aprovacao: { include: { pastor: { omit: { googleId: true } } } },
      },
    });
    if (!repertorio) throw new NotFoundException('Repertório não encontrado.');

    return {
      repertorio: {
        ...repertorio,
        musicasIds: repertorio.musicas.map((m) => m.musicaId),
        musicas: repertorio.musicas.map((m) => m.musica),
      },
      escalacaoMusico: {
        id: escalacao.id,
        repertorioId: escalacao.repertorioId,
        usuarioId: escalacao.usuarioId,
        musicasEscaladas: escalacao.musicasEscaladas.map((me) => ({
          musicaId: me.musicaId,
          instrumento: me.instrumento,
        })),
      },
      musicasComConfirmacao: escalacao.musicasEscaladas.map((me) => ({
        musica: {
          ...me.musica,
          tags: (me.musica as any).tags?.map((mt: any) => mt.tag?.nome) ?? [],
        },
        instrumento: me.instrumento,
        confirmacao: me.confirmacao?.status ?? StatusConfirmacao.pendente,
      })),
    };
  }

  async escalar(dto: CreateEscalacaoDto) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: dto.usuarioId },
      select: { perfil: true },
    });
    if (!usuario) throw new NotFoundException('Usuário não encontrado.');
    if (usuario.perfil === PerfilMembro.Sonoplasta) {
      throw new BadRequestException(
        'Sonoplastas são escalados automaticamente e não podem ser escalados manualmente.',
      );
    }

    const exists = await this.prisma.escalacaoMusico.findUnique({
      where: {
        repertorioId_usuarioId: {
          repertorioId: dto.repertorioId,
          usuarioId: dto.usuarioId,
        },
      },
    });
    if (exists) throw new ConflictException('Este músico já está escalado neste repertório.');

    const escalacao = await this.prisma.escalacaoMusico.create({
      data: {
        repertorioId: dto.repertorioId,
        usuarioId: dto.usuarioId,
        musicasEscaladas: {
          create: dto.musicasEscaladas.map((me) => ({
            musicaId: me.musicaId,
            instrumento: me.instrumento,
            confirmacao: { create: { musicaId: me.musicaId, status: StatusConfirmacao.pendente } },
          })),
        },
      },
      include: {
        musicasEscaladas: { include: { confirmacao: true } },
        repertorio: true,
      },
    });

    // Notificar músico escalado
    await this.notificacoes.notificarEscalacao(
      dto.usuarioId,
      dto.repertorioId,
      escalacao.repertorio.nome,
      escalacao.repertorio.dataCulto,
    );

    return escalacao;
  }

  async remover(escalacaoId: number) {
    const escalacao = await this.prisma.escalacaoMusico.findUnique({
      where: { id: escalacaoId },
      include: { usuario: { select: { perfil: true } } },
    });
    if (!escalacao) throw new NotFoundException('Escalação não encontrada.');
    if (escalacao.usuario.perfil === PerfilMembro.Sonoplasta) {
      throw new BadRequestException(
        'A escalação do sonoplasta é automática e não pode ser removida manualmente.',
      );
    }
    await this.prisma.escalacaoMusico.delete({ where: { id: escalacaoId } });
  }

  async confirmar(dto: ConfirmacaoDto) {
    const musicaEscalada = await this.prisma.musicaEscalada.findUnique({
      where: {
        escalacaoId_musicaId: {
          escalacaoId: dto.escalacaoMusicoId,
          musicaId: dto.musicaId,
        },
      },
    });
    if (!musicaEscalada) throw new NotFoundException('Música escalada não encontrada.');

    const status = dto.status as unknown as StatusConfirmacao;
    const result = await this.prisma.confirmacaoMusica.upsert({
      where: { musicaEscaladaId: musicaEscalada.id },
      create: { musicaEscaladaId: musicaEscalada.id, musicaId: dto.musicaId, status },
      update: { status },
      include: {
        musica: true,
        musicaEscalada: {
          include: {
            escalacao: {
              include: {
                repertorio: true,
                usuario: { select: { id: true, nome: true } },
              },
            },
          },
        },
      },
    });

    // Notificar o criador do repertório (ministro) sobre a confirmação
    const escalacao = result.musicaEscalada.escalacao;
    const repertorio = escalacao.repertorio;
    const criadorId = repertorio.criadorId;

    // Destinatários: criador (ministro) + todos os pastores/ADMs da igreja
    const destinatarios = new Set<number>();
    if (criadorId !== escalacao.usuarioId) {
      destinatarios.add(criadorId);
    }
    if (repertorio.igrejaId) {
      const pastoresAdms = await this.notificacoes.getPastoresAdmsPorIgreja(repertorio.igrejaId);
      pastoresAdms
        .filter((uid) => uid !== escalacao.usuarioId)
        .forEach((uid) => destinatarios.add(uid));
    }

    await Promise.all(
      [...destinatarios].map((uid) =>
        this.notificacoes.notificarMusicoConfirmou(
          uid,
          escalacao.usuario.nome,
          result.musica.titulo,
          status,
          repertorio.id,
          repertorio.nome,
        ),
      ),
    );

    return result;
  }

  async getConfirmacoesRepertorio(
    repertorioId: number,
    userId?: number,
    perfil?: PerfilMembro,
  ) {
    if (userId !== undefined) {
      await this.validarAcessoIgrejaSonoplasta(repertorioId, userId, perfil);
    }
    const escalacoes = await this.prisma.escalacaoMusico.findMany({
      where: { repertorioId },
      include: {
        usuario: {
          select: {
            id: true,
            nome: true,
            email: true,
            funcao: true,
            avatar: true,
            perfil: true,
          },
        },
        musicasEscaladas: {
          include: {
            musica: { include: { tags: { include: { tag: true } } } },
            confirmacao: true,
          },
        },
      },
    });

    const escalacoesComMusicos = escalacoes.filter(
      (escalacao) => escalacao.usuario.perfil !== PerfilMembro.Sonoplasta,
    );
    let totalConhecem = 0;
    let totalNaoConhecem = 0;
    let totalPendentes = 0;

    const porMusico = escalacoesComMusicos.map((e) => {
      const musicasComConfirmacao = e.musicasEscaladas.map((me) => {
        const status = me.confirmacao?.status ?? StatusConfirmacao.pendente;
        if (status === StatusConfirmacao.conhece) totalConhecem++;
        else if (status === StatusConfirmacao.nao_conhece) totalNaoConhecem++;
        else totalPendentes++;
        return {
          musica: { ...me.musica, tags: (me.musica as any).tags?.map((mt: any) => mt.tag?.nome) ?? [] },
          instrumento: me.instrumento,
          confirmacao: status,
        };
      });
      return { usuario: e.usuario, musicasComConfirmacao };
    });

    return {
      repertorioId,
      totalMusicos: escalacoesComMusicos.length,
      totalConhecem,
      totalNaoConhecem,
      totalPendentes,
      porMusico,
    };
  }

  private async validarAcessoIgrejaSonoplasta(
    repertorioId: number,
    userId: number,
    perfil?: PerfilMembro,
  ) {
    if (perfil !== PerfilMembro.Sonoplasta) return;

    const repertorio = await this.prisma.repertorio.findUnique({
      where: { id: repertorioId },
      select: { igrejaId: true },
    });
    if (!repertorio?.igrejaId) {
      throw new NotFoundException('Repertório não encontrado.');
    }

    const vinculo = await this.prisma.membroIgreja.findUnique({
      where: {
        usuarioId_igrejaId: {
          usuarioId: userId,
          igrejaId: repertorio.igrejaId,
        },
      },
      select: { id: true },
    });
    if (!vinculo) throw new NotFoundException('Repertório não encontrado.');
  }

  async getPendentesCount(userId: number, fromDate?: Date): Promise<number> {
    const date = fromDate ?? getHojeDataCulto();
    const result = await this.prisma.confirmacaoMusica.count({
      where: {
        status: StatusConfirmacao.pendente,
        musicaEscalada: { escalacao: { usuarioId: userId, repertorio: { dataCulto: { gte: date } } } },
      },
    });
    return result;
  }
}
