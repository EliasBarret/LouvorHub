import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificacoesService } from '../notificacoes/notificacoes.service';
import { DisponibilidadeService } from '../indisponibilidades/disponibilidade.service';
import { CreateEscalacaoDto } from './dto/create-escalacao.dto';
import { ConfirmacaoDto } from './dto/confirmacao.dto';
import { PresencaDto, SubstituirDto } from './dto/presenca.dto';
import { PerfilMembro, StatusConfirmacao, StatusPresenca } from '@prisma/client';
import { getHojeDataCulto, getInicioCulto, isoDataCulto } from '../common/utils/data-culto';
import { funcaoDoInstrumento, funcoesDoMembro } from '../common/utils/funcoes';

type UsuarioLogado = { id: number; perfil: PerfilMembro };

/** Perfis que montam as escalas e, por isso, enxergam o motivo de uma recusa de presença. */
const PERFIS_QUE_GERENCIAM: PerfilMembro[] = [
  PerfilMembro.ADM,
  PerfilMembro.Pastor,
  PerfilMembro.Ministro,
];

@Injectable()
export class EscalacoesService {
  constructor(
    private prisma: PrismaService,
    private notificacoes: NotificacoesService,
    private disponibilidade: DisponibilidadeService,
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
      statusPresenca: e.statusPresenca,
      pedirConfirmacao: e.repertorio.pedirConfirmacao && perfil !== PerfilMembro.Sonoplasta,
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
        statusPresenca: escalacao.statusPresenca,
        motivoRecusa: escalacao.motivoRecusa,
        respondidoEm: escalacao.respondidoEm,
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
      { pedirConfirmacao: escalacao.repertorio.pedirConfirmacao },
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
    // O motivo da recusa é visto por quem monta a escala e pela própria pessoa.
    const veTodosOsMotivos =
      userId === undefined || (!!perfil && PERFIS_QUE_GERENCIAM.includes(perfil));
    const repertorio = await this.prisma.repertorio.findUnique({
      where: { id: repertorioId },
      select: { pedirConfirmacao: true },
    });
    const pedirConfirmacao = repertorio?.pedirConfirmacao ?? false;
    let totalConhecem = 0;
    let totalNaoConhecem = 0;
    let totalPendentes = 0;
    const presenca = { total: 0, confirmados: 0, pendentes: 0, recusados: 0 };

    const porMusico = escalacoesComMusicos.map((e) => {
      const recusou = pedirConfirmacao && e.statusPresenca === StatusPresenca.recusado;
      const musicasComConfirmacao = e.musicasEscaladas.map((me) => {
        const status = me.confirmacao?.status ?? StatusConfirmacao.pendente;
        // Quem não poderá participar não deve pesar nas pendências das músicas.
        if (!recusou) {
          if (status === StatusConfirmacao.conhece) totalConhecem++;
          else if (status === StatusConfirmacao.nao_conhece) totalNaoConhecem++;
          else totalPendentes++;
        }
        return {
          musica: { ...me.musica, tags: (me.musica as any).tags?.map((mt: any) => mt.tag?.nome) ?? [] },
          instrumento: me.instrumento,
          confirmacao: status,
        };
      });
      if (pedirConfirmacao) {
        presenca.total++;
        if (e.statusPresenca === StatusPresenca.confirmado) presenca.confirmados++;
        else if (e.statusPresenca === StatusPresenca.recusado) presenca.recusados++;
        else presenca.pendentes++;
      }
      return {
        usuario: e.usuario,
        statusPresenca: e.statusPresenca,
        motivoRecusa: veTodosOsMotivos || e.usuario.id === userId ? e.motivoRecusa : null,
        respondidoEm: e.respondidoEm,
        musicasComConfirmacao,
      };
    });

    return {
      repertorioId,
      pedirConfirmacao,
      totalMusicos: escalacoesComMusicos.length,
      totalConhecem,
      totalNaoConhecem,
      totalPendentes,
      presenca,
      porMusico,
    };
  }

  // ─── Presença ────────────────────────────────────────────────────────────────

  /** O próprio escalado diz se poderá participar. Pode mudar de ideia até o início do culto. */
  async responderPresenca(userId: number, repertorioId: number, dto: PresencaDto) {
    const escalacao = await this.prisma.escalacaoMusico.findUnique({
      where: { repertorioId_usuarioId: { repertorioId, usuarioId: userId } },
      include: {
        repertorio: {
          select: {
            id: true,
            nome: true,
            dataCulto: true,
            horario: true,
            criadorId: true,
            igrejaId: true,
            pedirConfirmacao: true,
          },
        },
        usuario: { select: { nome: true } },
      },
    });
    if (!escalacao) throw new NotFoundException('Você não está escalado(a) neste repertório.');

    const repertorio = escalacao.repertorio;
    if (!repertorio.pedirConfirmacao) {
      throw new BadRequestException('Esta escala não pede confirmação de presença.');
    }
    if (getInicioCulto(repertorio.dataCulto, repertorio.horario) < new Date()) {
      throw new BadRequestException('O culto já começou: não é mais possível alterar sua resposta.');
    }

    const recusando = dto.status === 'recusado';
    const motivo = recusando ? dto.motivo?.trim() || null : null;
    const atualizada = await this.prisma.escalacaoMusico.update({
      where: { id: escalacao.id },
      data: {
        statusPresenca: recusando ? StatusPresenca.recusado : StatusPresenca.confirmado,
        motivoRecusa: motivo,
        respondidoEm: new Date(),
      },
      select: { statusPresenca: true, motivoRecusa: true, respondidoEm: true },
    });

    // Só avisa quem monta a escala quando a recusa pede ação, ou quando a pessoa volta atrás.
    const voltouAtras = !recusando && escalacao.statusPresenca === StatusPresenca.recusado;
    if (recusando || voltouAtras) {
      const destinatarios = await this.destinatariosDeAvisoDaEscala(repertorio, userId);
      await Promise.all(
        destinatarios.map((destinatarioId) =>
          this.notificacoes.notificarPresencaRespondida(
            destinatarioId,
            escalacao.usuario.nome,
            recusando ? 'recusado' : 'confirmado',
            motivo,
            repertorio.id,
            repertorio.nome,
            repertorio.dataCulto,
          ),
        ),
      );
    }

    return { repertorioId, ...atualizada };
  }

  /** Quem montou a escala e os pastores/ADMs da igreja, menos a própria pessoa. */
  private async destinatariosDeAvisoDaEscala(
    repertorio: { criadorId: number; igrejaId: number | null },
    excluirUsuarioId: number,
  ): Promise<number[]> {
    const destinatarios = new Set<number>([repertorio.criadorId]);
    if (repertorio.igrejaId) {
      (await this.notificacoes.getPastoresAdmsPorIgreja(repertorio.igrejaId)).forEach((id) =>
        destinatarios.add(id),
      );
    }
    destinatarios.delete(excluirUsuarioId);
    return [...destinatarios];
  }

  /** Troca uma pessoa por outra em todas as músicas dela, mantendo os instrumentos. */
  async substituir(usuario: UsuarioLogado, repertorioId: number, dto: SubstituirDto) {
    const repertorio = await this.carregarParaGestao(usuario, repertorioId);
    if (dto.deUsuarioId === dto.paraUsuarioId) {
      throw new BadRequestException('Escolha uma pessoa diferente para substituir.');
    }

    const saindo = await this.prisma.escalacaoMusico.findUnique({
      where: { repertorioId_usuarioId: { repertorioId, usuarioId: dto.deUsuarioId } },
      include: { usuario: { select: { perfil: true } }, musicasEscaladas: true },
    });
    if (!saindo || saindo.usuario.perfil === PerfilMembro.Sonoplasta) {
      throw new NotFoundException('A pessoa a substituir não está escalada neste repertório.');
    }

    const entrando = await this.prisma.usuario.findUnique({
      where: { id: dto.paraUsuarioId },
      select: { perfil: true, membros: { select: { igrejaId: true, perfil: true } } },
    });
    if (!entrando) throw new NotFoundException('Usuário não encontrado.');
    if (
      entrando.perfil === PerfilMembro.Sonoplasta ||
      entrando.membros.some((membro) => membro.perfil === PerfilMembro.Sonoplasta)
    ) {
      throw new BadRequestException('Sonoplastas são escalados automaticamente.');
    }
    if (repertorio.igrejaId && !entrando.membros.some((membro) => membro.igrejaId === repertorio.igrejaId)) {
      throw new BadRequestException('A pessoa escolhida não faz parte da igreja desta escala.');
    }
    const jaEscalada = await this.prisma.escalacaoMusico.findUnique({
      where: { repertorioId_usuarioId: { repertorioId, usuarioId: dto.paraUsuarioId } },
      select: { id: true },
    });
    if (jaEscalada) throw new ConflictException('Essa pessoa já está escalada neste repertório.');

    await this.prisma.$transaction(async (tx) => {
      const nova = await tx.escalacaoMusico.create({
        data: { repertorioId, usuarioId: dto.paraUsuarioId },
        select: { id: true },
      });
      for (const musica of saindo.musicasEscaladas) {
        await tx.musicaEscalada.create({
          data: {
            escalacaoId: nova.id,
            musicaId: musica.musicaId,
            instrumento: musica.instrumento,
            confirmacao: { create: { musicaId: musica.musicaId, status: StatusConfirmacao.pendente } },
          },
        });
      }
      await tx.escalacaoMusico.delete({ where: { id: saindo.id } });
    });

    await Promise.all([
      this.notificacoes.notificarEscalacao(
        dto.paraUsuarioId,
        repertorio.id,
        repertorio.nome,
        repertorio.dataCulto,
        { pedirConfirmacao: repertorio.pedirConfirmacao, forcar: true },
      ),
      this.notificacoes.notificarRemocaoEscalacao(
        dto.deUsuarioId,
        repertorio.id,
        repertorio.nome,
        repertorio.dataCulto,
      ),
    ]);

    return { substituido: true, paraUsuarioId: dto.paraUsuarioId };
  }

  /**
   * Quem pode assumir o lugar de alguém: toca o mesmo instrumento, ainda não está na escala,
   * disponíveis primeiro e, entre eles, quem foi escalado menos vezes no período.
   */
  async getSubstitutos(usuario: UsuarioLogado, repertorioId: number, usuarioId: number) {
    const repertorio = await this.carregarParaGestao(usuario, repertorioId);
    if (!repertorio.igrejaId) {
      throw new BadRequestException('A escala não tem igreja definida.');
    }

    const [saindo, escaladas, membros] = await Promise.all([
      this.prisma.escalacaoMusico.findUnique({
        where: { repertorioId_usuarioId: { repertorioId, usuarioId } },
        include: { musicasEscaladas: { select: { instrumento: true } } },
      }),
      this.prisma.escalacaoMusico.findMany({ where: { repertorioId }, select: { usuarioId: true } }),
      this.prisma.membroIgreja.findMany({
        where: { igrejaId: repertorio.igrejaId },
        include: {
          usuario: {
            select: { id: true, nome: true, avatar: true, funcao: true, instrumentos: true, perfil: true },
          },
        },
      }),
    ]);
    if (!saindo) throw new NotFoundException('A pessoa não está escalada neste repertório.');

    const funcoesAlvo = new Set(
      saindo.musicasEscaladas.map((musica) => funcaoDoInstrumento(musica.instrumento)),
    );
    const jaNaEscala = new Set(escaladas.map((escalada) => escalada.usuarioId));
    const situacao = new Map(
      (
        await this.disponibilidade.getDisponibilidade(repertorio.igrejaId, isoDataCulto(repertorio.dataCulto), {
          excluirRepertorioId: repertorioId,
        })
      ).map((item) => [item.usuarioId, item]),
    );
    const ordemStatus = { disponivel: 0, escalado_no_dia: 1, indisponivel: 2 } as const;

    return membros
      .filter(
        (membro) =>
          membro.perfil !== PerfilMembro.Sonoplasta &&
          membro.usuario.perfil !== PerfilMembro.Sonoplasta &&
          !jaNaEscala.has(membro.usuarioId),
      )
      .map((membro) => {
        const funcoes = funcoesDoMembro(membro.usuario.instrumentos, [membro.usuario.perfil, membro.perfil]);
        const disponibilidade = situacao.get(membro.usuarioId);
        return {
          usuarioId: membro.usuarioId,
          nome: membro.usuario.nome,
          avatar: membro.usuario.avatar,
          funcao: membro.usuario.funcao,
          instrumentos: membro.usuario.instrumentos,
          funcoes,
          status: disponibilidade?.status ?? 'disponivel',
          motivo: disponibilidade?.motivo ?? null,
          detalhe: disponibilidade?.detalhe ?? null,
          escalasNoPeriodo: disponibilidade?.escalasNoPeriodo ?? 0,
          ultimaEscala: disponibilidade?.ultimaEscala ?? null,
        };
      })
      .filter((candidato) => candidato.funcoes.some((funcao) => funcoesAlvo.has(funcao)))
      .sort(
        (a, b) =>
          ordemStatus[a.status] - ordemStatus[b.status] ||
          a.escalasNoPeriodo - b.escalasNoPeriodo ||
          (a.ultimaEscala ?? '').localeCompare(b.ultimaEscala ?? '') ||
          a.nome.localeCompare(b.nome, 'pt-BR'),
      );
  }

  /** Reenvia o pedido de presença a quem ainda não respondeu (uma pessoa ou todas). */
  async lembrar(usuario: UsuarioLogado, repertorioId: number, usuarioId?: number) {
    const repertorio = await this.carregarParaGestao(usuario, repertorioId);
    if (!repertorio.pedirConfirmacao) {
      throw new BadRequestException('Esta escala não pede confirmação de presença.');
    }

    const pendentes = await this.prisma.escalacaoMusico.findMany({
      where: {
        repertorioId,
        statusPresenca: StatusPresenca.pendente,
        usuario: { perfil: { not: PerfilMembro.Sonoplasta } },
        ...(usuarioId !== undefined && { usuarioId }),
      },
      select: { usuarioId: true },
    });
    if (usuarioId !== undefined && pendentes.length === 0) {
      throw new BadRequestException('Essa pessoa não tem presença pendente.');
    }

    let enviados = 0;
    for (const pendente of pendentes) {
      const enviada = await this.notificacoes.notificarLembretePresenca(
        pendente.usuarioId,
        repertorio.id,
        repertorio.nome,
        repertorio.dataCulto,
      );
      if (enviada) enviados++;
    }
    return { enviados, pendentes: pendentes.length };
  }

  /** Carrega a escala para quem a gerencia, exigindo vínculo com a igreja (exceto ADM). */
  private async carregarParaGestao(usuario: UsuarioLogado, repertorioId: number) {
    const repertorio = await this.prisma.repertorio.findUnique({
      where: { id: repertorioId },
      select: {
        id: true,
        nome: true,
        dataCulto: true,
        igrejaId: true,
        pedirConfirmacao: true,
      },
    });
    if (!repertorio) throw new NotFoundException('Repertório não encontrado.');

    if (usuario.perfil !== PerfilMembro.ADM && repertorio.igrejaId) {
      const vinculo = await this.prisma.membroIgreja.findUnique({
        where: { usuarioId_igrejaId: { usuarioId: usuario.id, igrejaId: repertorio.igrejaId } },
        select: { id: true },
      });
      if (!vinculo) throw new ForbiddenException('Você não faz parte da igreja desta escala.');
    }
    return repertorio;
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

  /** Pendências do usuário: músicas sem resposta ("conheço") e presenças ainda não respondidas. */
  async getPendentesCount(userId: number, fromDate?: Date): Promise<number> {
    const date = fromDate ?? getHojeDataCulto();
    const [musicas, presencas] = await Promise.all([
      this.prisma.confirmacaoMusica.count({
        where: {
          status: StatusConfirmacao.pendente,
          musicaEscalada: { escalacao: { usuarioId: userId, repertorio: { dataCulto: { gte: date } } } },
        },
      }),
      this.prisma.escalacaoMusico.count({
        where: {
          usuarioId: userId,
          statusPresenca: StatusPresenca.pendente,
          musicasEscaladas: { some: {} },
          repertorio: { dataCulto: { gte: date }, pedirConfirmacao: true },
        },
      }),
    ]);
    return musicas + presencas;
  }
}
