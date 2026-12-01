import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PerfilMembro } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { menosMeses } from '../musicas/uso-musicas';
import { parseDataIso } from '../common/utils/data-culto';
import {
  DisponibilidadeMembro,
  montarDisponibilidade,
} from './disponibilidade';

const PERFIS_QUE_MONTAM_ESCALA: PerfilMembro[] = [
  PerfilMembro.ADM,
  PerfilMembro.Pastor,
  PerfilMembro.Ministro,
];

@Injectable()
export class DisponibilidadeService {
  constructor(private prisma: PrismaService) {}

  /** Só quem monta escalas enxerga a disponibilidade (e o motivo) dos membros da própria igreja. */
  async validarAcesso(
    usuario: { id: number; perfil: PerfilMembro },
    igrejaId: number,
  ) {
    if (!PERFIS_QUE_MONTAM_ESCALA.includes(usuario.perfil)) {
      throw new ForbiddenException(
        'Apenas Administrador, Pastor ou Ministro podem consultar a disponibilidade.',
      );
    }
    if (usuario.perfil === PerfilMembro.ADM) return;
    const vinculo = await this.prisma.membroIgreja.findUnique({
      where: { usuarioId_igrejaId: { usuarioId: usuario.id, igrejaId } },
      select: { id: true },
    });
    if (!vinculo)
      throw new ForbiddenException('Você não faz parte desta igreja.');
  }

  /**
   * Situação de cada membro da igreja numa data: disponível, indisponível (período informado
   * por ele) ou já escalado em outro culto no mesmo dia, mais o histórico recente de escalas.
   */
  async getDisponibilidade(
    igrejaId: number,
    dataIso: string,
    opcoes: { excluirRepertorioId?: number; meses?: number } = {},
  ): Promise<DisponibilidadeMembro[]> {
    const data = parseDataIso(dataIso);
    if (!data)
      throw new BadRequestException('Informe a data no formato AAAA-MM-DD.');

    const vinculos = await this.prisma.membroIgreja.findMany({
      where: { igrejaId },
      select: { usuarioId: true },
    });
    const membros = vinculos.map((vinculo) => vinculo.usuarioId);
    if (membros.length === 0) return [];

    const outraEscala =
      opcoes.excluirRepertorioId !== undefined
        ? { id: { not: opcoes.excluirRepertorioId } }
        : {};
    const tocando = {
      usuarioId: { in: membros },
      statusPresenca: { not: 'recusado' as const },
      musicasEscaladas: { some: {} },
    };

    const [indisponibilidades, conflitos, escalas] = await Promise.all([
      this.prisma.indisponibilidadeMusico.findMany({
        where: {
          usuarioId: { in: membros },
          dataInicio: { lte: data },
          dataFim: { gte: data },
        },
        orderBy: { dataInicio: 'asc' },
      }),
      this.prisma.escalacaoMusico.findMany({
        where: {
          ...tocando,
          repertorio: {
            dataCulto: data,
            status: { not: 'reprovado' },
            ...outraEscala,
          },
        },
        select: {
          usuarioId: true,
          repertorio: { select: { nome: true, horario: true } },
        },
      }),
      this.prisma.escalacaoMusico.findMany({
        where: {
          ...tocando,
          repertorio: {
            igrejaId,
            dataCulto: { gte: menosMeses(data, opcoes.meses ?? 3), lt: data },
            status: { not: 'reprovado' },
            ...outraEscala,
          },
        },
        select: {
          usuarioId: true,
          repertorio: { select: { dataCulto: true } },
        },
      }),
    ]);

    return montarDisponibilidade({
      membros,
      indisponibilidades,
      conflitosNoDia: conflitos.map((conflito) => ({
        usuarioId: conflito.usuarioId,
        repertorioNome: conflito.repertorio.nome,
        horario: conflito.repertorio.horario,
      })),
      escalasNoPeriodo: escalas.map((escala) => ({
        usuarioId: escala.usuarioId,
        dataCulto: escala.repertorio.dataCulto,
      })),
    });
  }
}
