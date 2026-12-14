import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificacoesService } from '../notificacoes/notificacoes.service';
import {
  CreateRepertorioDto,
  UpdateRepertorioDto,
  MusicaRepertorioDto,
  BlocoRepertorioDto,
  PaletaCoresItemDto,
} from './dto/create-repertorio.dto';
import { ReprovacaoDto } from './dto/aprovacao.dto';
import { Prisma, PerfilMembro, StatusPresenca, StatusRepertorio } from '@prisma/client';
import { isoDataCulto } from '../common/utils/data-culto';
import {
  calcularDiffEscalacoes,
  DiffEscalacoes,
  resolverPares,
} from './escalacao-diff';
import { resolverConducao } from './conducao';

type Cliente = Prisma.TransactionClient;

const INCLUDE_MUSICA_REPERTORIO = {
  versao: { select: { id: true, nome: true, tom: true, tomFeminino: true } },
  conducao: { select: { id: true, nome: true } },
  musica: {
    include: {
      tags: { include: { tag: true } },
      versoes: {
        select: { id: true, nome: true, principal: true, tom: true, tomFeminino: true },
        orderBy: [{ ordem: 'asc' as const }, { id: 'asc' as const }],
      },
      partes: {
        orderBy: { ordem: 'asc' as const },
        select: {
          musicaId: true,
          ordem: true,
          tom: true,
          trecho: true,
          musica: { select: { titulo: true, tom: true } },
          versao: { select: { nome: true, tom: true } },
        },
      },
    },
  },
} satisfies Prisma.RepertorioMusicaInclude;

type MusicaDoRepertorio = Prisma.RepertorioMusicaGetPayload<{
  include: typeof INCLUDE_MUSICA_REPERTORIO;
}>;

@Injectable()
export class RepertoriosService {
  constructor(
    private prisma: PrismaService,
    private notificacoes: NotificacoesService,
  ) {}

  private include = {
    blocos: {
      orderBy: { ordem: 'asc' as const },
      include: {
        musicas: {
          orderBy: { ordem: 'asc' as const },
          include: INCLUDE_MUSICA_REPERTORIO,
        },
      },
    },
    musicas: { include: INCLUDE_MUSICA_REPERTORIO, orderBy: { ordem: 'asc' as const } },
    aprovacao: { include: { pastor: { select: { id: true, nome: true, email: true } } } },
    criador: { select: { id: true, nome: true, email: true } },
    igreja: true,
    escalacoes: {
      // O motivo de uma recusa só é visto por quem monta a escala (ver EscalacoesService.getConfirmacoesRepertorio).
      omit: { motivoRecusa: true },
      include: {
        usuario: {
          select: {
            id: true,
            nome: true,
            email: true,
            perfil: true,
            instrumentos: true,
          },
        },
        musicasEscaladas: true,
      },
    },
  };

  async getAll(page = 0, size = 50, usuario?: { id: number; perfil: PerfilMembro }) {
    const where = await this.filtroVisibilidade(usuario);
    const [repertorios, total] = await this.prisma.$transaction([
      this.prisma.repertorio.findMany({
        skip: page * size,
        take: size,
        where,
        include: this.include,
        orderBy: { dataCulto: 'desc' },
      }),
      this.prisma.repertorio.count({ where }),
    ]);
    return { conteudo: repertorios.map(this.format), total, pagina: page, tamanhoPagina: size };
  }

  async getById(id: number) {
    const rep = await this.prisma.repertorio.findUnique({ where: { id }, include: this.include });
    if (!rep) throw new NotFoundException('Repertório não encontrado.');
    return this.format(rep);
  }

  async getPendentes(usuario?: { id: number; perfil: PerfilMembro }) {
    const where: any = { status: StatusRepertorio.aguardando_aprovacao };
    const igrejaIds = await this.getIgrejaIdsSonoplasta(usuario);
    if (igrejaIds) where.igrejaId = { in: igrejaIds };
    const reps = await this.prisma.repertorio.findMany({ where, include: this.include, orderBy: { dataCulto: 'asc' } });
    return reps.map(this.format);
  }

  async getByIdForUsuario(id: number, usuario: { id: number; perfil: PerfilMembro }) {
    const filtro = await this.filtroVisibilidade(usuario);
    if (Object.keys(filtro).length === 0) return this.getById(id);

    const rep = await this.prisma.repertorio.findFirst({
      where: { AND: [{ id }, filtro] },
      include: this.include,
    });
    // 404 (e não 403) para não revelar a existência de repertórios fora do alcance do usuário.
    if (!rep) throw new NotFoundException('Repertório não encontrado.');
    return this.format(rep);
  }

  /**
   * Quais repertórios o usuário pode ver (listagem, detalhe e calendário):
   * - ADM e Pastor (quem aprova): todos;
   * - Sonoplasta: os das igrejas em que tem vínculo;
   * - Ministro: os das suas igrejas, os que criou e aqueles em que foi escalado;
   * - Músico e Cantor: apenas aqueles em que foi escalado.
   * Perfil desconhecido cai no caso mais restrito.
   */
  private async filtroVisibilidade(
    usuario?: { id: number; perfil: PerfilMembro },
  ): Promise<Prisma.RepertorioWhereInput> {
    if (!usuario) return {};
    if (usuario.perfil === PerfilMembro.ADM || usuario.perfil === PerfilMembro.Pastor) return {};

    const escalado: Prisma.RepertorioWhereInput = { escalacoes: { some: { usuarioId: usuario.id } } };

    if (usuario.perfil === PerfilMembro.Sonoplasta) {
      return { igrejaId: { in: await this.getIgrejaIds(usuario.id) } };
    }
    if (usuario.perfil === PerfilMembro.Ministro) {
      return {
        OR: [
          { igrejaId: { in: await this.getIgrejaIds(usuario.id) } },
          { criadorId: usuario.id },
          escalado,
        ],
      };
    }
    return escalado;
  }

  private async getIgrejaIds(usuarioId: number): Promise<number[]> {
    const vinculos = await this.prisma.membroIgreja.findMany({
      where: { usuarioId },
      select: { igrejaId: true },
    });
    return vinculos.map((vinculo) => vinculo.igrejaId);
  }

  async create(dto: CreateRepertorioDto, userId: number) {
    const todasMusicas = this.resolverMusicas(dto);
    await this.validarSemSonoplastasNasMusicas(todasMusicas);
    await this.validarVersoes(todasMusicas);
    const conducoes = this.resolverConducoes(todasMusicas);

    const pedirConfirmacao = dto.pedirConfirmacao ?? true;
    const rep = await this.prisma.repertorio.create({
      data: {
        nome: dto.nome,
        dataCulto: new Date(dto.dataCulto),
        horario: dto.horario,
        horarioFim: dto.horarioFim,
        tipoCulto: dto.tipoCulto,
        localCulto: dto.localCulto,
        aviso: dto.aviso,
        paletaCores: this.paletaParaBanco(dto.paletaCores) ?? undefined,
        pedirConfirmacao,
        status: dto.status ?? StatusRepertorio.aguardando_aprovacao,
        criadorId: userId,
        igrejaId: dto.igrejaId,
      },
      select: { id: true },
    });

    await this.salvarBlocosEMusicas(rep.id, dto, conducoes);

    await this.criarEscalacoes(rep.id, todasMusicas, dto.igrejaId);

    const escalados = await this.notificacoes.getEscaladosComPerfil(rep.id);
    const repertorioCompleto = await this.getById(rep.id);
    const dataCulto = new Date(dto.dataCulto);
    await Promise.all(
      escalados.map((escalado) =>
        this.notificacoes.notificarEscalacao(escalado.usuarioId, rep.id, dto.nome, dataCulto, {
          pedirConfirmacao,
          sonoplasta: escalado.sonoplasta,
        }),
      ),
    );

    if (dto.igrejaId) {
      const pastoresIds = await this.notificacoes.getPastoresAdmsPorIgreja(dto.igrejaId);
      await this.notificacoes.notificarRepertorioPendenteAprovacao(pastoresIds, rep.id, dto.nome);
    }

    return repertorioCompleto;
  }

  /**
   * Edita o repertório sem apagar a equipe: compara o que está gravado com o que chegou
   * e mexe só no que mudou. Quem continua escalado mantém as respostas de "conheço" e de
   * presença, e só os afetados recebem aviso.
   */
  async update(id: number, dto: UpdateRepertorioDto) {
    const todasMusicas = this.resolverMusicas(dto);
    await this.validarSemSonoplastasNasMusicas(todasMusicas);
    await this.validarVersoes(todasMusicas);

    const antes = await this.prisma.repertorio.findUnique({
      where: { id },
      select: {
        dataCulto: true,
        horario: true,
        horarioFim: true,
        localCulto: true,
        igrejaId: true,
        pedirConfirmacao: true,
        musicas: { select: { musicaId: true, tomOverride: true, versaoId: true, conducaoId: true } },
        escalacoes: {
          select: {
            usuarioId: true,
            usuario: { select: { perfil: true } },
            musicasEscaladas: { select: { musicaId: true, instrumento: true } },
          },
        },
      },
    });
    if (!antes) throw new NotFoundException('Repertório não encontrado.');

    const dataCulto = new Date(dto.dataCulto);
    const igrejaId = dto.igrejaId ?? antes.igrejaId;
    const pedirConfirmacao = dto.pedirConfirmacao ?? antes.pedirConfirmacao;

    const paresAntes = antes.escalacoes.flatMap((escalacao) =>
      escalacao.musicasEscaladas.map((musica) => ({
        usuarioId: escalacao.usuarioId,
        musicaId: musica.musicaId,
        instrumento: musica.instrumento,
      })),
    );
    const diff = calcularDiffEscalacoes(paresAntes, resolverPares(todasMusicas));
    const usuariosDaEquipe = new Set(
      resolverPares(todasMusicas).map((par) => par.usuarioId),
    );
    // Quem não aparece mais em nenhuma música sai da escala (sonoplastas são tratados à parte).
    const usuariosParaRemover = antes.escalacoes
      .filter(
        (escalacao) =>
          escalacao.usuario.perfil !== PerfilMembro.Sonoplasta &&
          !usuariosDaEquipe.has(escalacao.usuarioId),
      )
      .map((escalacao) => escalacao.usuarioId);

    const conducoesAntes = new Map(antes.musicas.map((musica) => [musica.musicaId, musica.conducaoId]));
    const conducoes = this.resolverConducoes(todasMusicas, conducoesAntes);
    // Quem passou a conduzir uma música que antes não conduzia recebe o aviso de alteração.
    const novosCondutores = [...conducoes]
      .filter(([musicaId, usuarioId]) => usuarioId !== null && conducoesAntes.get(musicaId) !== usuarioId)
      .map(([, usuarioId]) => usuarioId as number);

    const mudancas = this.compararAgenda(antes, dto, dataCulto);
    const tomAlterado = this.musicasComTomAlterado(antes.musicas, todasMusicas);

    await this.prisma.$transaction(async (tx) => {
      await tx.aprovacaoRepertorio.deleteMany({ where: { repertorioId: id } });
      await tx.repertorio.update({
        where: { id },
        data: {
          nome: dto.nome,
          dataCulto,
          horario: dto.horario,
          horarioFim: dto.horarioFim,
          tipoCulto: dto.tipoCulto,
          localCulto: dto.localCulto,
          aviso: dto.aviso,
          // Telas antigas não enviam estes campos: omitir preserva o que já existe.
          ...(dto.paletaCores !== undefined && {
            paletaCores: this.paletaParaBanco(dto.paletaCores) ?? Prisma.DbNull,
          }),
          ...(dto.pedirConfirmacao !== undefined && { pedirConfirmacao: dto.pedirConfirmacao }),
          igrejaId: dto.igrejaId,
          status: StatusRepertorio.aguardando_aprovacao,
        },
        select: { id: true },
      });

      await tx.repertorioMusica.deleteMany({ where: { repertorioId: id } });
      await tx.blocoRepertorio.deleteMany({ where: { repertorioId: id } });
      await this.salvarBlocosEMusicas(id, dto, conducoes, tx);

      await this.aplicarDiffEscalacoes(tx, id, diff, usuariosParaRemover);
      await this.sincronizarSonoplastas(id, igrejaId, tx);
      // Nova data/horário, ou confirmação ligada agora: todo mundo precisa responder de novo.
      if (pedirConfirmacao && (mudancas.agenda || !antes.pedirConfirmacao)) {
        await tx.escalacaoMusico.updateMany({
          where: { repertorioId: id, usuario: { perfil: { not: PerfilMembro.Sonoplasta } } },
          data: { statusPresenca: StatusPresenca.pendente, motivoRecusa: null, respondidoEm: null },
        });
      }
    });

    await this.avisarAlteracoes({
      repertorioId: id,
      nome: dto.nome,
      dataCulto,
      horario: dto.horario,
      igrejaId,
      pedirConfirmacao,
      ativouConfirmacao: pedirConfirmacao && !antes.pedirConfirmacao,
      diff,
      sonoplastasAntes: antes.escalacoes
        .filter((escalacao) => escalacao.usuario.perfil === PerfilMembro.Sonoplasta)
        .map((escalacao) => escalacao.usuarioId),
      agendaMudou: mudancas.agenda,
      localMudou: mudancas.local,
      conteudoMudou:
        diff.criar.length + diff.remover.length + diff.trocarInstrumento.length > 0 ||
        tomAlterado.length > 0 ||
        this.mudouConjuntoDeMusicas(antes.musicas, todasMusicas),
      usuariosDeMusicasComTomAlterado: [
        ...this.usuariosDasMusicas(todasMusicas, tomAlterado),
        ...novosCondutores,
      ],
    });

    return this.getById(id);
  }

  async remove(id: number, usuario: { id: number; perfil: PerfilMembro }) {
    const where: Prisma.RepertorioWhereInput = { id };
    if (usuario.perfil !== PerfilMembro.ADM) {
      if (usuario.perfil !== PerfilMembro.Ministro && usuario.perfil !== PerfilMembro.Pastor) {
        throw new ForbiddenException('Apenas Administrador, Pastor ou Ministro podem excluir escalas.');
      }
      where.OR = [
        { igrejaId: null },
        { igreja: { membros: { some: { usuarioId: usuario.id } } } },
      ];
    }
    const { count } = await this.prisma.repertorio.deleteMany({ where });
    if (!count) throw new NotFoundException('Escala não encontrada nas suas igrejas.');
  }

  async publicar(id: number) {
    await this.getById(id);
    const rep = await this.prisma.repertorio.update({
      where: { id },
      data: { status: StatusRepertorio.aguardando_aprovacao },
      include: this.include,
    });
    return this.format(rep);
  }

  async aprovar(id: number, pastorId: number) {
    const rep = await this.getById(id);
    await this.prisma.$transaction([
      this.prisma.aprovacaoRepertorio.upsert({
        where: { repertorioId: id },
        create: { repertorioId: id, pastorId, status: 'aprovado' },
        update: { pastorId, status: 'aprovado', motivo: null },
      }),
      this.prisma.repertorio.update({
        where: { id },
        data: { status: StatusRepertorio.aprovado },
      }),
    ]);

    const notificarIds = new Set<number>([rep.criadorId]);
    const escalados = await this.notificacoes.getEscaladosPorRepertorio(id);
    escalados.forEach((uid) => notificarIds.add(uid));
    await this.notificacoes.notificarRepertorioAprovado([...notificarIds], id, rep.nome);

    return this.getById(id);
  }

  async reprovar(id: number, pastorId: number, dto: ReprovacaoDto) {
    const rep = await this.getById(id);
    await this.prisma.$transaction([
      this.prisma.aprovacaoRepertorio.upsert({
        where: { repertorioId: id },
        create: { repertorioId: id, pastorId, status: 'reprovado', motivo: dto.motivo },
        update: { pastorId, status: 'reprovado', motivo: dto.motivo },
      }),
      this.prisma.repertorio.update({
        where: { id },
        data: { status: StatusRepertorio.reprovado },
      }),
    ]);

    const notificarIds = new Set<number>([rep.criadorId]);
    const escalados = await this.notificacoes.getEscaladosPorRepertorio(id);
    escalados.forEach((uid) => notificarIds.add(uid));
    await this.notificacoes.notificarRepertorioReprovado([...notificarIds], id, rep.nome, dto.motivo);

    return this.getById(id);
  }

  getTiposCulto() {
    return this.prisma.tipoCulto.findMany({
      orderBy: [{ horario: 'asc' }, { nome: 'asc' }],
    });
  }

  /** Retorna lista plana de todas as músicas (de blocos ou da lista legada). */
  private resolverMusicas(dto: CreateRepertorioDto): MusicaRepertorioDto[] {
    if (dto.blocos?.length) {
      return dto.blocos.flatMap((b) => b.musicas);
    }
    return dto.musicas ?? [];
  }

  /** Persiste blocos (se presentes) e músicas (com ou sem bloco) no banco. */
  private async salvarBlocosEMusicas(
    repertorioId: number,
    dto: CreateRepertorioDto,
    conducoes: Map<number, number | null>,
    db: Cliente = this.prisma,
  ) {
    if (dto.blocos?.length) {
      for (let blocoIdx = 0; blocoIdx < dto.blocos.length; blocoIdx++) {
        const blocoDto: BlocoRepertorioDto = dto.blocos[blocoIdx];
        const bloco = await db.blocoRepertorio.create({
          data: {
            repertorioId,
            nome: blocoDto.nome,
            descricao: blocoDto.descricao,
            ordem: blocoIdx,
          },
          select: { id: true },
        });
        for (let musicaIdx = 0; musicaIdx < blocoDto.musicas.length; musicaIdx++) {
          const m = blocoDto.musicas[musicaIdx];
          await db.repertorioMusica.create({
            data: {
              repertorioId,
              musicaId: m.musicaId,
              blocoId: bloco.id,
              ordem: musicaIdx,
              tomOverride: m.tomOverride,
              versaoId: m.versaoId ?? null,
              conducaoId: conducoes.get(m.musicaId) ?? null,
            },
          });
        }
      }
    } else if (dto.musicas?.length) {
      // Legado: lista plana sem blocos
      for (let i = 0; i < dto.musicas.length; i++) {
        const m = dto.musicas[i];
        await db.repertorioMusica.create({
          data: {
            repertorioId,
            musicaId: m.musicaId,
            ordem: i,
            tomOverride: m.tomOverride,
            versaoId: m.versaoId ?? null,
            conducaoId: conducoes.get(m.musicaId) ?? null,
          },
        });
      }
    }
  }

  /**
   * Quem conduz cada música (por `musicaId`). Omitido no formulário, mantém o anterior
   * enquanto a pessoa seguir escalada na música.
   */
  private resolverConducoes(
    musicas: MusicaRepertorioDto[],
    anteriores = new Map<number, number | null>(),
  ): Map<number, number | null> {
    const conducoes = new Map<number, number | null>();
    for (const musica of musicas) {
      const conducao = resolverConducao(musica, anteriores.get(musica.musicaId));
      if (conducao === 'invalida') {
        throw new BadRequestException(
          'Quem conduz a música precisa estar escalado nela. Escale a pessoa antes de defini-la na condução.',
        );
      }
      conducoes.set(musica.musicaId, conducao);
    }
    return conducoes;
  }

  /**
   * Ajuste rápido da condução de uma música, sem reabrir a edição da escala.
   * Não muda músicas nem equipe, então não volta a escala para aprovação.
   */
  async definirConducao(repertorioId: number, musicaId: number, usuarioId: number | null) {
    const musica = await this.prisma.repertorioMusica.findUnique({
      where: { repertorioId_musicaId: { repertorioId, musicaId } },
      select: { conducaoId: true, musica: { select: { titulo: true } }, repertorio: { select: { nome: true } } },
    });
    if (!musica) throw new NotFoundException('Música não encontrada nesta escala.');

    if (usuarioId !== null) {
      const escalado = await this.prisma.musicaEscalada.findFirst({
        where: { musicaId, escalacao: { repertorioId, usuarioId } },
        select: { id: true },
      });
      if (!escalado) {
        throw new BadRequestException('Quem conduz a música precisa estar escalado nela.');
      }
    }

    await this.prisma.repertorioMusica.update({
      where: { repertorioId_musicaId: { repertorioId, musicaId } },
      data: { conducaoId: usuarioId },
    });

    if (usuarioId !== null && usuarioId !== musica.conducaoId) {
      await this.notificacoes.notificarAlteracaoRepertorio(
        [usuarioId],
        repertorioId,
        musica.repertorio.nome,
        `Você vai conduzir “${musica.musica.titulo}”.`,
      );
    }
    return this.getById(repertorioId);
  }

  private async criarEscalacoes(
    repertorioId: number,
    musicas: MusicaRepertorioDto[],
    igrejaId?: number | null,
  ) {
    for (const par of resolverPares(musicas)) {
      await this.upsertMusicaEscalada(this.prisma, repertorioId, par.usuarioId, par.musicaId, par.instrumento);
    }
    await this.incluirSonoplastas(repertorioId, igrejaId, this.prisma);
  }

  /** Aplica só as diferenças na equipe: quem não mudou mantém "conheço" e presença. */
  private async aplicarDiffEscalacoes(
    db: Cliente,
    repertorioId: number,
    diff: DiffEscalacoes,
    usuariosParaRemover: number[],
  ) {
    if (diff.remover.length > 0) {
      await db.musicaEscalada.deleteMany({
        where: {
          escalacao: { repertorioId },
          OR: diff.remover.map((par) => ({
            musicaId: par.musicaId,
            escalacao: { usuarioId: par.usuarioId },
          })),
        },
      });
    }
    if (usuariosParaRemover.length > 0) {
      await db.escalacaoMusico.deleteMany({
        where: { repertorioId, usuarioId: { in: usuariosParaRemover } },
      });
    }
    for (const par of diff.trocarInstrumento) {
      await db.musicaEscalada.updateMany({
        where: { musicaId: par.musicaId, escalacao: { repertorioId, usuarioId: par.usuarioId } },
        data: { instrumento: par.instrumento },
      });
    }
    for (const par of diff.criar) {
      await this.upsertMusicaEscalada(db, repertorioId, par.usuarioId, par.musicaId, par.instrumento);
    }
  }

  private async validarSemSonoplastasNasMusicas(musicas: MusicaRepertorioDto[]) {
    const usuarioIds = [
      ...new Set(
        musicas.flatMap((musica) => [
          ...(musica.cantores ?? []),
          ...(musica.musicos ?? []).map((musico) => musico.usuarioId),
        ]),
      ),
    ];
    if (usuarioIds.length === 0) return;

    const sonoplastas = await this.prisma.usuario.findMany({
      where: { id: { in: usuarioIds }, perfil: PerfilMembro.Sonoplasta },
      select: { id: true },
    });
    if (sonoplastas.length > 0) {
      throw new BadRequestException(
        'Sonoplastas são escalados automaticamente e não podem ser vinculados a músicas.',
      );
    }
  }

  private async incluirSonoplastas(
    repertorioId: number,
    igrejaId: number | null | undefined,
    db: Cliente,
  ): Promise<number[]> {
    if (igrejaId == null) return [];

    const sonoplastas = await db.usuario.findMany({
      where: {
        perfil: PerfilMembro.Sonoplasta,
        membros: { some: { igrejaId } },
      },
      select: { id: true },
    });
    if (sonoplastas.length === 0) return [];

    await db.escalacaoMusico.createMany({
      data: sonoplastas.map((usuario) => ({
        repertorioId,
        usuarioId: usuario.id,
      })),
      skipDuplicates: true,
    });
    return sonoplastas.map((usuario) => usuario.id);
  }

  /** Inclui os sonoplastas da igreja e tira os que não pertencem mais a ela. */
  private async sincronizarSonoplastas(
    repertorioId: number,
    igrejaId: number | null | undefined,
    db: Cliente,
  ) {
    const ids = await this.incluirSonoplastas(repertorioId, igrejaId, db);
    await db.escalacaoMusico.deleteMany({
      where: {
        repertorioId,
        usuario: { perfil: PerfilMembro.Sonoplasta },
        usuarioId: { notIn: ids },
      },
    });
  }

  private async getIgrejaIdsSonoplasta(usuario?: { id: number; perfil: PerfilMembro }) {
    if (usuario?.perfil !== PerfilMembro.Sonoplasta) return undefined;
    return this.getIgrejaIds(usuario.id);
  }

  private async upsertMusicaEscalada(
    db: Cliente,
    repertorioId: number,
    usuarioId: number,
    musicaId: number,
    instrumento: string,
  ) {
    const escalacao = await db.escalacaoMusico.upsert({
      where: { repertorioId_usuarioId: { repertorioId, usuarioId } },
      create: { repertorioId, usuarioId },
      update: {},
    });
    const musicaEscalada = await db.musicaEscalada.upsert({
      where: { escalacaoId_musicaId: { escalacaoId: escalacao.id, musicaId } },
      create: { escalacaoId: escalacao.id, musicaId, instrumento },
      update: { instrumento },
    });
    await db.confirmacaoMusica.upsert({
      where: { musicaEscaladaId: musicaEscalada.id },
      create: { musicaEscaladaId: musicaEscalada.id, musicaId, status: 'pendente' },
      update: {},
    });
  }

  /** Normaliza a paleta para o JSON gravado; vazia vira null. */
  private paletaParaBanco(paleta?: PaletaCoresItemDto[]): Prisma.InputJsonValue | null {
    const itens = (paleta ?? [])
      .map((item) => {
        const cores = [...new Set(item.cores.map((cor) => cor.toUpperCase()))];
        const nomes = this.nomesDasCores(cores, item.nomes);
        return { descricao: item.descricao.trim(), cores, ...(nomes && { nomes }) };
      })
      .filter((item) => item.descricao || item.cores.length > 0);
    return itens.length > 0 ? itens : null;
  }

  /** Guarda só nomes de texto, não vazios (até 30 caracteres), de cores presentes na vestimenta. */
  private nomesDasCores(cores: string[], nomes?: Record<string, unknown>): Record<string, string> | null {
    if (!nomes || typeof nomes !== 'object') return null;
    const resultado: Record<string, string> = {};
    for (const [hex, nome] of Object.entries(nomes)) {
      const codigo = hex.toUpperCase();
      if (typeof nome !== 'string' || !cores.includes(codigo)) continue;
      const limpo = nome.trim().slice(0, 30);
      if (limpo) resultado[codigo] = limpo;
    }
    return Object.keys(resultado).length > 0 ? resultado : null;
  }

  private compararAgenda(
    antes: { dataCulto: Date; horario: string | null; horarioFim: string | null; localCulto: string | null },
    dto: CreateRepertorioDto,
    dataCulto: Date,
  ) {
    const normalizar = (valor?: string | null) => valor?.trim() || null;
    return {
      agenda:
        isoDataCulto(antes.dataCulto) !== isoDataCulto(dataCulto) ||
        normalizar(antes.horario) !== normalizar(dto.horario) ||
        normalizar(antes.horarioFim) !== normalizar(dto.horarioFim),
      local: normalizar(antes.localCulto) !== normalizar(dto.localCulto),
    };
  }

  /** Músicas que continuam no repertório mas mudaram de tom ou de versão. */
  private musicasComTomAlterado(
    antes: { musicaId: number; tomOverride: string | null; versaoId?: number | null }[],
    depois: MusicaRepertorioDto[],
  ): number[] {
    const chave = (tomOverride?: string | null, versaoId?: number | null) =>
      `${tomOverride?.trim() || ''}|${versaoId ?? ''}`;
    const tomAntes = new Map(antes.map((musica) => [musica.musicaId, chave(musica.tomOverride, musica.versaoId)]));
    return depois
      .filter(
        (musica) =>
          tomAntes.has(musica.musicaId) &&
          tomAntes.get(musica.musicaId) !== chave(musica.tomOverride, musica.versaoId),
      )
      .map((musica) => musica.musicaId);
  }

  /** A versão escolhida precisa ser da própria música. */
  private async validarVersoes(musicas: MusicaRepertorioDto[]) {
    const comVersao = musicas.filter((musica) => musica.versaoId);
    if (comVersao.length === 0) return;
    const versoes = await this.prisma.musicaVersao.findMany({
      where: { id: { in: comVersao.map((musica) => musica.versaoId!) } },
      select: { id: true, musicaId: true },
    });
    const donoDaVersao = new Map(versoes.map((versao) => [versao.id, versao.musicaId]));
    if (comVersao.some((musica) => donoDaVersao.get(musica.versaoId!) !== musica.musicaId)) {
      throw new BadRequestException('A versão escolhida não pertence à música.');
    }
  }

  private usuariosDasMusicas(musicas: MusicaRepertorioDto[], musicaIds: number[]): number[] {
    const alvo = new Set(musicaIds);
    return resolverPares(musicas.filter((musica) => alvo.has(musica.musicaId))).map((par) => par.usuarioId);
  }

  private mudouConjuntoDeMusicas(
    antes: { musicaId: number }[],
    depois: MusicaRepertorioDto[],
  ): boolean {
    const idsAntes = new Set(antes.map((musica) => musica.musicaId));
    const idsDepois = new Set(depois.map((musica) => musica.musicaId));
    return idsAntes.size !== idsDepois.size || [...idsDepois].some((id) => !idsAntes.has(id));
  }

  /** Avisa só quem foi afetado pela edição, sem repetir notificações. */
  private async avisarAlteracoes(aviso: {
    repertorioId: number;
    nome: string;
    dataCulto: Date;
    horario?: string | null;
    igrejaId?: number | null;
    pedirConfirmacao: boolean;
    ativouConfirmacao: boolean;
    diff: DiffEscalacoes;
    sonoplastasAntes: number[];
    agendaMudou: boolean;
    localMudou: boolean;
    conteudoMudou: boolean;
    usuariosDeMusicasComTomAlterado: number[];
  }) {
    const { repertorioId, nome, dataCulto, diff } = aviso;
    const atuais = await this.notificacoes.getEscaladosComPerfil(repertorioId);
    const entraram = new Set(diff.entraram);
    const sonoplastasAntes = new Set(aviso.sonoplastasAntes);
    const tratados = new Set<number>();

    const novos = atuais.filter(
      (escalado) =>
        entraram.has(escalado.usuarioId) ||
        (escalado.sonoplasta && !sonoplastasAntes.has(escalado.usuarioId)),
    );
    await Promise.all(
      novos.map((escalado) =>
        this.notificacoes.notificarEscalacao(escalado.usuarioId, repertorioId, nome, dataCulto, {
          pedirConfirmacao: aviso.pedirConfirmacao,
          sonoplasta: escalado.sonoplasta,
          forcar: true,
        }),
      ),
    );
    novos.forEach((escalado) => tratados.add(escalado.usuarioId));

    await Promise.all(
      diff.sairam.map((usuarioId) =>
        this.notificacoes.notificarRemocaoEscalacao(usuarioId, repertorioId, nome, dataCulto),
      ),
    );

    if (aviso.agendaMudou || aviso.localMudou) {
      const todos = atuais.filter((escalado) => !tratados.has(escalado.usuarioId)).map((escalado) => escalado.usuarioId);
      if (todos.length > 0) {
        await this.notificacoes.notificarAlteracaoAgenda(
          todos,
          repertorioId,
          nome,
          dataCulto,
          aviso.horario,
          aviso.agendaMudou && aviso.pedirConfirmacao,
        );
      }
      todos.forEach((usuarioId) => tratados.add(usuarioId));
    }

    const afetados = new Set([...diff.alteradas, ...aviso.usuariosDeMusicasComTomAlterado]);
    const musicos = atuais
      .filter((escalado) => !escalado.sonoplasta && !tratados.has(escalado.usuarioId) && afetados.has(escalado.usuarioId))
      .map((escalado) => escalado.usuarioId);
    if (musicos.length > 0) {
      await this.notificacoes.notificarAlteracaoRepertorio(
        musicos,
        repertorioId,
        nome,
        'Suas músicas ou instrumentos nesta escala mudaram. Confira os detalhes.',
      );
    }
    musicos.forEach((usuarioId) => tratados.add(usuarioId));

    // Confirmação ligada agora (e a data não mudou): quem já estava na escala precisa responder.
    if (aviso.ativouConfirmacao && !aviso.agendaMudou) {
      const naoAvisados = atuais.filter((escalado) => !escalado.sonoplasta && !tratados.has(escalado.usuarioId));
      await Promise.all(
        naoAvisados.map((escalado) =>
          this.notificacoes.notificarLembretePresenca(escalado.usuarioId, repertorioId, nome, dataCulto),
        ),
      );
      naoAvisados.forEach((escalado) => tratados.add(escalado.usuarioId));
    }

    if (aviso.conteudoMudou) {
      const sonoplastas = atuais
        .filter((escalado) => escalado.sonoplasta && !tratados.has(escalado.usuarioId))
        .map((escalado) => escalado.usuarioId);
      if (sonoplastas.length > 0) {
        await this.notificacoes.notificarAlteracaoRepertorio(
          sonoplastas,
          repertorioId,
          nome,
          'As músicas ou a equipe mudaram.',
        );
      }
    }

    if (aviso.igrejaId) {
      const pastoresIds = await this.notificacoes.getPastoresAdmsPorIgreja(aviso.igrejaId);
      await this.notificacoes.notificarRepertorioPendenteAprovacao(pastoresIds, repertorioId, nome);
    }
  }

  private format(rep: any) {
    const escalacoes = rep.escalacoes ?? [];

    const formatMusica = (rm: MusicaDoRepertorio) => {
      const musicaId = rm.musicaId;
      const cantores: any[] = [];
      const musicos: any[] = [];
      for (const escalacao of escalacoes) {
        const me = escalacao.musicasEscaladas?.find((m: any) => m.musicaId === musicaId);
        if (me) {
          if (me.instrumento === 'Cantor') {
            cantores.push(escalacao.usuario);
          } else {
            musicos.push({ ...escalacao.usuario, instrumento: me.instrumento });
          }
        }
      }
      const partes = (rm.musica?.partes ?? []).map((parte) => ({
        musicaId: parte.musicaId,
        ordem: parte.ordem,
        titulo: parte.musica?.titulo ?? '',
        trecho: parte.trecho ?? null,
        versaoNome: parte.versao?.nome ?? null,
        tom: parte.tom || parte.versao?.tom || parte.musica?.tom || null,
      }));
      return {
        ...rm.musica,
        tags: rm.musica?.tags?.map((mt) => mt.tag?.nome) ?? [],
        partes,
        tomOverride: rm.tomOverride ?? null,
        versaoId: rm.versaoId ?? null,
        conducao: rm.conducao ?? null,
        versao: rm.versao ?? null,
        // Prioridade: tom do culto > tom da versão escolhida > tom da música > (medley) tom da 1ª parte.
        tomEfetivo:
          rm.tomOverride ||
          rm.versao?.tom ||
          rm.musica?.tom ||
          partes[0]?.tom ||
          '',
        cantores,
        musicos,
      };
    };

    // Blocos estruturados
    const blocos = (rep.blocos ?? []).map((bloco: any) => ({
      id: bloco.id,
      nome: bloco.nome,
      descricao: bloco.descricao ?? null,
      ordem: bloco.ordem,
      musicas: (bloco.musicas ?? []).map(formatMusica),
    }));

    // Lista plana (para músicas sem bloco ou compatibilidade legada)
    const musicasSemBloco = (rep.musicas ?? []).filter((rm: any) => !rm.blocoId);

    return {
      ...rep,
      blocos,
      musicasIds: rep.musicas?.map((rm: any) => rm.musicaId) ?? [],
      musicas: rep.musicas?.map(formatMusica) ?? [],
      musicasSemBloco: musicasSemBloco.map(formatMusica),
    };
  }
}

