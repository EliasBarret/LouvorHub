import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EscalacoesService } from '../escalacoes/escalacoes.service';
import { getHojeDataCulto } from '../common/utils/data-culto';
import { PerfilMembro } from '@prisma/client';

@Injectable()
export class DashboardService {
  constructor(
    private prisma: PrismaService,
    private escalacoesService: EscalacoesService,
  ) {}

  async getStats(userId: number, perfil: PerfilMembro) {
    const today = getHojeDataCulto();
    const igrejaIds = perfil === PerfilMembro.Sonoplasta
      ? (await this.prisma.membroIgreja.findMany({
          where: { usuarioId: userId },
          select: { igrejaId: true },
        })).map((vinculo) => vinculo.igrejaId)
      : undefined;
    const repertorioWhere = {
      dataCulto: { gte: today },
      ...(igrejaIds !== undefined && { igrejaId: { in: igrejaIds } }),
    };
    const [proximosCultos, musicasEscaladas, aguardandoConfirmacao] = await Promise.all([
      this.prisma.escalacaoMusico.count({
        where: {
          usuarioId: userId,
          repertorio: repertorioWhere,
        },
      }),
      this.prisma.musicaEscalada.count({
        where: { escalacao: { usuarioId: userId, repertorio: repertorioWhere } },
      }),
      perfil === PerfilMembro.Sonoplasta
        ? 0
        : this.escalacoesService.getPendentesCount(userId, today),
    ]);

    return [
      { icon: 'calendar_today', label: 'PRÓXIMOS CULTOS', value: proximosCultos, color: '#8B5FC0' },
      { icon: 'music_note', label: 'MÚSICAS ESCALADAS', value: musicasEscaladas, color: '#8B5FC0' },
      {
        icon: 'schedule',
        label: 'AGUARDANDO CONFIRMAÇÃO',
        value: aguardandoConfirmacao,
        color: aguardandoConfirmacao > 0 ? '#C9A84C' : '#10B981',
      },
    ];
  }

  async getEscalacoes(userId: number, perfil: PerfilMembro) {
    return this.escalacoesService.getMinhasEscalacoes(userId, perfil);
  }
}
