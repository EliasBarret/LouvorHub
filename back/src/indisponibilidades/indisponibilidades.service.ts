import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  getHojeDataCulto,
  isoDataCulto,
  parseDataIso,
} from '../common/utils/data-culto';
import {
  CreateIndisponibilidadeDto,
  UpdateIndisponibilidadeDto,
} from './dto/create-indisponibilidade.dto';

const MAXIMO_DIAS = 366;

@Injectable()
export class IndisponibilidadesService {
  constructor(private prisma: PrismaService) {}

  /** Indisponibilidades do próprio usuário; por padrão só as que ainda não terminaram. */
  async listar(usuarioId: number, incluirPassadas = false) {
    const itens = await this.prisma.indisponibilidadeMusico.findMany({
      where: {
        usuarioId,
        ...(!incluirPassadas && { dataFim: { gte: getHojeDataCulto() } }),
      },
      orderBy: { dataInicio: 'asc' },
    });
    return itens.map((item) => this.formatar(item));
  }

  async criar(usuarioId: number, dto: CreateIndisponibilidadeDto) {
    const { dataInicio, dataFim } = this.validarPeriodo(dto);
    const criada = await this.prisma.indisponibilidadeMusico.create({
      data: {
        usuarioId,
        dataInicio,
        dataFim,
        motivo: dto.motivo?.trim() || null,
      },
    });
    return {
      ...this.formatar(criada),
      escalas: await this.escalasNoPeriodo(usuarioId, dataInicio, dataFim),
    };
  }

  async atualizar(
    usuarioId: number,
    id: number,
    dto: UpdateIndisponibilidadeDto,
  ) {
    const { dataInicio, dataFim } = this.validarPeriodo(dto);
    const existente = await this.prisma.indisponibilidadeMusico.findFirst({
      where: { id, usuarioId },
      select: { id: true },
    });
    if (!existente)
      throw new NotFoundException('Indisponibilidade não encontrada.');

    const atualizada = await this.prisma.indisponibilidadeMusico.update({
      where: { id },
      data: { dataInicio, dataFim, motivo: dto.motivo?.trim() || null },
    });
    return {
      ...this.formatar(atualizada),
      escalas: await this.escalasNoPeriodo(usuarioId, dataInicio, dataFim),
    };
  }

  async remover(usuarioId: number, id: number) {
    const removidas = await this.prisma.indisponibilidadeMusico.deleteMany({
      where: { id, usuarioId },
    });
    if (removidas.count === 0)
      throw new NotFoundException('Indisponibilidade não encontrada.');
  }

  private validarPeriodo(dto: CreateIndisponibilidadeDto) {
    const dataInicio = parseDataIso(dto.dataInicio);
    const dataFim = parseDataIso(dto.dataFim);
    if (!dataInicio || !dataFim)
      throw new BadRequestException('Informe datas válidas.');
    if (dataFim < dataInicio) {
      throw new BadRequestException(
        'A data final não pode ser anterior à inicial.',
      );
    }
    if (dataFim < getHojeDataCulto()) {
      throw new BadRequestException('Esse período já passou.');
    }
    const dias = (dataFim.getTime() - dataInicio.getTime()) / 86_400_000 + 1;
    if (dias > MAXIMO_DIAS) {
      throw new BadRequestException('O período pode ter no máximo um ano.');
    }
    return { dataInicio, dataFim };
  }

  /** Escalas em que a pessoa já está dentro do período (para avisá-la de que deve recusar). */
  private async escalasNoPeriodo(usuarioId: number, de: Date, ate: Date) {
    const escalacoes = await this.prisma.escalacaoMusico.findMany({
      where: {
        usuarioId,
        statusPresenca: { not: 'recusado' },
        usuario: { perfil: { not: 'Sonoplasta' } },
        repertorio: {
          dataCulto: { gte: de, lte: ate },
          status: { not: 'reprovado' },
        },
      },
      select: {
        repertorio: {
          select: { id: true, nome: true, dataCulto: true, horario: true },
        },
      },
      orderBy: { repertorio: { dataCulto: 'asc' } },
    });
    return escalacoes.map(({ repertorio }) => ({
      repertorioId: repertorio.id,
      nome: repertorio.nome,
      dataCulto: isoDataCulto(repertorio.dataCulto),
      horario: repertorio.horario,
    }));
  }

  private formatar(item: {
    id: number;
    dataInicio: Date;
    dataFim: Date;
    motivo: string | null;
    criadoEm: Date;
  }) {
    return {
      id: item.id,
      dataInicio: isoDataCulto(item.dataInicio),
      dataFim: isoDataCulto(item.dataFim),
      motivo: item.motivo,
      criadoEm: item.criadoEm,
    };
  }
}
