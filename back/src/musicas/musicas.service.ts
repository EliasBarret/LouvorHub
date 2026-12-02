import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FormatoMusica, OrigemMusica, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMusicaDto, UpdateMusicaDto } from './dto/create-musica.dto';
import { MedleyParteDto } from './dto/medley-parte.dto';
import { getHojeDataCulto } from '../common/utils/data-culto';
import { agregarUsoMusicas, menosMeses, UsoMusica } from './uso-musicas';
import {
  camposLegadosInformados,
  espelhoDaPrincipal,
  normalizarVersoes,
  Referencia,
  VersaoNormalizada,
} from './versoes';
import { sequenciaDeTons, validarPartes } from './medley';

/** Quanto do histórico é consultado para saber a última vez que uma música foi tocada. */
const MESES_DE_HISTORICO = 24;

const INCLUDE_MUSICA = {
  tags: { include: { tag: true } },
  versoes: { orderBy: [{ ordem: 'asc' }, { id: 'asc' }] },
  partes: {
    orderBy: { ordem: 'asc' },
    include: {
      musica: { select: { id: true, titulo: true, artista: true, capaUrl: true, tom: true } },
      versao: { select: { id: true, nome: true, tom: true } },
    },
  },
} satisfies Prisma.MusicaInclude;

type MusicaCompleta = Prisma.MusicaGetPayload<{ include: typeof INCLUDE_MUSICA }>;

type Cliente = Prisma.TransactionClient | PrismaService;

const TAGS_DEFAULT = [
  { nome: 'Adoração', cor: '#8B5FC0' },
  { nome: 'Celebração', cor: '#C9A84C' },
  { nome: 'Lenta', cor: '#6B7280' },
  { nome: 'Animada', cor: '#10B981' },
  { nome: 'Evangelismo', cor: '#EF4444' },
  { nome: 'Santa Ceia', cor: '#3B82F6' },
  { nome: 'Ofertório', cor: '#F59E0B' },
  { nome: 'Louvor', cor: '#EC4899' },
  { nome: 'Oração', cor: '#8B5CF6' },
  { nome: 'Infantil', cor: '#06B6D4' },
];

const TONS = [
  'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B',
  'Cm', 'C#m', 'Dm', 'D#m', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'A#m', 'Bm',
];

const INSTRUMENTOS = [
  'Violão', 'Guitarra', 'Baixo', 'Teclado', 'Bateria',
  'Vocais', 'Flauta', 'Saxofone', 'Trompete', 'Violino',
  'Gaita', 'Percussão', 'Pandeiro', 'Cajon',
];

@Injectable()
export class MusicasService {
  constructor(private prisma: PrismaService) {}

  async getAll(page = 0, size = 50, formato?: FormatoMusica) {
    const where: Prisma.MusicaWhereInput | undefined = formato ? { formato } : undefined;
    const [musicas, total] = await this.prisma.$transaction([
      this.prisma.musica.findMany({
        where,
        skip: page * size,
        take: size,
        include: INCLUDE_MUSICA,
        orderBy: { titulo: 'asc' },
      }),
      this.prisma.musica.count({ where }),
    ]);
    return {
      conteudo: musicas.map((m) => this.format(m)),
      total,
      pagina: page,
      tamanhoPagina: size,
    };
  }

  async buscar(q: string) {
    const termo = q?.trim() ?? '';
    const musicas = await this.prisma.musica.findMany({
      where: termo
        ? {
            OR: [
              { titulo: { contains: termo, mode: 'insensitive' } },
              { artista: { contains: termo, mode: 'insensitive' } },
              { tom: { contains: termo, mode: 'insensitive' } },
              { tomFeminino: { contains: termo, mode: 'insensitive' } },
            ],
          }
        : undefined,
      include: INCLUDE_MUSICA,
      orderBy: { titulo: 'asc' },
      take: 100,
    });
    return musicas.map((m) => this.format(m));
  }

  async getById(id: number) {
    const musica = await this.prisma.musica.findUnique({
      where: { id },
      include: INCLUDE_MUSICA,
    });
    if (!musica) throw new NotFoundException('Música não encontrada.');
    return this.format(musica);
  }

  async create(dto: CreateMusicaDto, userId: number) {
    const id = await this.criar(dto, userId);
    return this.getById(id);
  }

  /** Cria e devolve o id; aceita uma transação (usado também pela importação). */
  async criar(dto: CreateMusicaDto, userId: number, db: Cliente = this.prisma): Promise<number> {
    const formato = dto.formato ?? FormatoMusica.musica;
    const origem = dto.origem ?? OrigemMusica.manual;
    await this.verificarDuplicada(origem, dto.externoId, undefined, db);
    const partes = formato === FormatoMusica.medley ? await this.validarMedley(dto.partes ?? [], undefined, db) : [];
    // O medley sem tom próprio começa no tom da primeira parte.
    const versoes = normalizarVersoes({
      ...dto,
      tom: dto.tom ?? (formato === FormatoMusica.medley ? partes[0]?.tom ?? '' : undefined),
    });

    const criada = await this.comDuplicidadeTratada(origem, dto.externoId, () =>
      db.musica.create({
        data: {
          titulo: dto.titulo.trim(),
          artista: dto.artista?.trim() ?? '',
          ...espelhoDaPrincipal(versoes),
          observacoes: dto.observacoes ?? '',
          formato,
          origem,
          capaUrl: dto.capaUrl || null,
          externoId: dto.externoId || null,
          isrc: dto.isrc || null,
          duracaoSeg: dto.duracaoSeg ?? null,
          criadoPorId: userId,
          tags: dto.tagIds?.length ? { create: dto.tagIds.map((tagId) => ({ tagId })) } : undefined,
          versoes: { create: versoes.map((versao) => this.dadosVersao(versao)) },
          partes: partes.length ? { create: partes } : undefined,
        },
        select: { id: true },
      }),
    );
    return criada.id;
  }

  /** O formato (música/medley) é fixo depois de criado. */
  async update(id: number, dto: UpdateMusicaDto) {
    const atual = await this.prisma.musica.findUnique({
      where: { id },
      select: { id: true, formato: true, origem: true, versoes: { select: { id: true, principal: true } } },
    });
    if (!atual) throw new NotFoundException('Música não encontrada.');

    const origem = dto.origem ?? atual.origem;
    if (dto.externoId) await this.verificarDuplicada(origem, dto.externoId, id);
    const partes =
      atual.formato === FormatoMusica.medley && dto.partes !== undefined
        ? await this.validarMedley(dto.partes, id)
        : undefined;

    await this.comDuplicidadeTratada(origem, dto.externoId, () =>
      this.prisma.$transaction(async (tx) => {
        const espelho = await this.salvarVersoes(tx, id, atual.versoes, dto);

        if (dto.tagIds !== undefined) {
          await tx.musicaTag.deleteMany({ where: { musicaId: id } });
          if (dto.tagIds.length) {
            await tx.musicaTag.createMany({ data: dto.tagIds.map((tagId) => ({ musicaId: id, tagId })) });
          }
        }
        if (partes) {
          await tx.medleyParte.deleteMany({ where: { medleyId: id } });
          await tx.medleyParte.createMany({ data: partes.map((parte) => ({ ...parte, medleyId: id })) });
        }

        await tx.musica.update({
          where: { id },
          data: {
            ...(dto.titulo && { titulo: dto.titulo.trim() }),
            ...(dto.artista !== undefined && { artista: dto.artista?.trim() ?? '' }),
            ...(dto.observacoes !== undefined && { observacoes: dto.observacoes ?? '' }),
            ...(dto.origem !== undefined && { origem: dto.origem }),
            ...(dto.externoId !== undefined && { externoId: dto.externoId || null }),
            ...(dto.capaUrl !== undefined && { capaUrl: dto.capaUrl || null }),
            ...(dto.isrc !== undefined && { isrc: dto.isrc || null }),
            ...(dto.duracaoSeg !== undefined && { duracaoSeg: dto.duracaoSeg ?? null }),
            ...espelho,
          },
          select: { id: true },
        });
      }),
    );
    return this.getById(id);
  }

  async remove(id: number) {
    await this.getById(id);
    const uso = await this.prisma.medleyParte.findFirst({
      where: { musicaId: id },
      select: { medley: { select: { titulo: true } } },
    });
    if (uso) {
      throw new ConflictException(
        `Esta música faz parte do medley "${uso.medley.titulo}". Remova-a do medley antes de excluir.`,
      );
    }
    await this.prisma.musica.delete({ where: { id } });
  }

  async getTags() {
    return this.prisma.tag.findMany({ orderBy: { nome: 'asc' } });
  }

  getTons() {
    return TONS;
  }

  getInstrumentos() {
    return INSTRUMENTOS;
  }

  /**
   * Quando e quantas vezes cada música foi tocada, calculado dos repertórios (o campo
   * `ultimoUso` da música não é atualizado). Repertórios reprovados não contam. Músicas
   * sem nenhum uso no histórico consultado não aparecem na lista.
   */
  async getUso(opcoes: {
    igrejaId?: number;
    meses?: number;
    excluirRepertorioId?: number;
  }): Promise<UsoMusica[]> {
    const hoje = getHojeDataCulto();
    const meses = Math.min(Math.max(opcoes.meses ?? 3, 1), MESES_DE_HISTORICO);
    const registros = await this.prisma.repertorioMusica.findMany({
      where: {
        repertorio: {
          status: { not: 'reprovado' },
          dataCulto: { gte: menosMeses(hoje, MESES_DE_HISTORICO) },
          ...(opcoes.igrejaId !== undefined && { igrejaId: opcoes.igrejaId }),
          ...(opcoes.excluirRepertorioId !== undefined && { id: { not: opcoes.excluirRepertorioId } }),
        },
      },
      select: { musicaId: true, repertorio: { select: { dataCulto: true } } },
    });
    return agregarUsoMusicas(
      registros.map((registro) => ({
        musicaId: registro.musicaId,
        dataCulto: registro.repertorio.dataCulto,
      })),
      hoje,
      menosMeses(hoje, meses),
    );
  }

  async getHistorico(id: number) {
    await this.getById(id);
    const registros = await this.prisma.repertorioMusica.findMany({
      where: { musicaId: id },
      include: {
        repertorio: {
          select: {
            id: true,
            nome: true,
            dataCulto: true,
            tipoCulto: true,
          },
        },
      },
      orderBy: { repertorio: { dataCulto: 'desc' } },
      take: 10,
    });
    return registros.map((r) => ({
      repertorioId: r.repertorioId,
      nome: r.repertorio.nome,
      dataCulto: r.repertorio.dataCulto,
      tipoCulto: r.repertorio.tipoCulto,
    }));
  }

  async seedTagsIfEmpty() {
    const count = await this.prisma.tag.count();
    if (count === 0) {
      await this.prisma.tag.createMany({ data: TAGS_DEFAULT });
    }
  }

  /** Mesmo `externoId` do mesmo provedor já cadastrado → 409 com o id existente. */
  private async verificarDuplicada(
    origem: OrigemMusica,
    externoId: string | undefined,
    ignorarId?: number,
    db: Cliente = this.prisma,
  ) {
    if (!externoId) return;
    const existente = await db.musica.findUnique({
      where: { origem_externoId: { origem, externoId } },
      select: { id: true },
    });
    if (existente && existente.id !== ignorarId) this.erroDuplicada(existente.id);
  }

  /** Corrida entre a checagem e o insert: o índice único devolve P2002. */
  private async comDuplicidadeTratada<T>(
    origem: OrigemMusica,
    externoId: string | undefined,
    gravar: () => Promise<T>,
  ): Promise<T> {
    try {
      return await gravar();
    } catch (erro) {
      if (externoId && erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
        const existente = await this.prisma.musica.findUnique({
          where: { origem_externoId: { origem, externoId } },
          select: { id: true },
        });
        if (existente) this.erroDuplicada(existente.id);
      }
      throw erro;
    }
  }

  private erroDuplicada(musicaId: number): never {
    throw new ConflictException({ message: 'Esta música já está na biblioteca.', data: { musicaId } });
  }

  /** Valida as partes (≥ 2, sem máximo) e devolve os dados prontos para gravar. */
  private async validarMedley(partes: MedleyParteDto[], medleyId?: number, db: Cliente = this.prisma) {
    const ids = [...new Set(partes.map((parte) => parte.musicaId))];
    const encontradas = await db.musica.findMany({
      where: { id: { in: ids } },
      select: { id: true, titulo: true, formato: true, versoes: { select: { id: true } } },
    });
    const erro = validarPartes(partes, encontradas, medleyId);
    if (erro) throw new BadRequestException(erro);
    return partes.map((parte, ordem) => ({
      musicaId: parte.musicaId,
      versaoId: parte.versaoId ?? null,
      ordem,
      tom: parte.tom?.trim() || null,
      trecho: parte.trecho || null,
    }));
  }

  /**
   * Upsert por id: atualiza as que vieram, cria as novas e apaga as ausentes (repertórios
   * que usavam uma versão apagada voltam ao tom da música). Sem `versoes` no corpo, os
   * campos antigos alteram só a versão principal. Devolve o espelho para a `Musica`.
   */
  private async salvarVersoes(
    tx: Prisma.TransactionClient,
    musicaId: number,
    existentes: { id: number; principal: boolean }[],
    dto: UpdateMusicaDto,
  ) {
    if (dto.versoes === undefined) {
      const legado = camposLegadosInformados(dto);
      if (Object.keys(legado).length === 0) return {};
      const principal = existentes.find((v) => v.principal) ?? existentes[0];
      if (principal) await tx.musicaVersao.update({ where: { id: principal.id }, data: legado });
      return legado;
    }

    const versoes = normalizarVersoes(dto);
    const idsExistentes = new Set(existentes.map((v) => v.id));
    const mantidas = versoes.filter((v) => v.id !== undefined && idsExistentes.has(v.id)).map((v) => v.id!);
    await tx.musicaVersao.deleteMany({ where: { musicaId, id: { notIn: mantidas } } });
    for (const versao of versoes) {
      const dados = this.dadosVersao(versao);
      if (versao.id !== undefined && idsExistentes.has(versao.id)) {
        await tx.musicaVersao.update({ where: { id: versao.id }, data: dados });
      } else {
        await tx.musicaVersao.create({ data: { ...dados, musicaId } });
      }
    }
    return espelhoDaPrincipal(versoes);
  }

  private dadosVersao(versao: VersaoNormalizada) {
    const { referencias, ...dados } = versao;
    return {
      ...dados,
      id: undefined,
      referencias: referencias.length
        ? (referencias as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull,
    };
  }

  private format(musica: MusicaCompleta) {
    const partes = musica.partes.map((parte) => ({
      id: parte.id,
      musicaId: parte.musicaId,
      versaoId: parte.versaoId ?? null,
      ordem: parte.ordem,
      tom: parte.tom ?? null,
      trecho: parte.trecho ?? null,
      titulo: parte.musica?.titulo ?? '',
      artista: parte.musica?.artista ?? '',
      capaUrl: parte.musica?.capaUrl ?? null,
      versaoNome: parte.versao?.nome ?? null,
      tomEfetivo: parte.tom || parte.versao?.tom || parte.musica?.tom || null,
    }));
    return {
      ...musica,
      tags: musica.tags.map((mt) => mt.tag?.nome).filter(Boolean),
      versoes: musica.versoes.map((versao) => ({
        ...versao,
        referencias: (versao.referencias ?? []) as unknown as Referencia[],
      })),
      partes,
      ...(musica.formato === FormatoMusica.medley && {
        sequenciaTons: sequenciaDeTons(partes.map((parte) => parte.tomEfetivo)),
      }),
    };
  }
}
