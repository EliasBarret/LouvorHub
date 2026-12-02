import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma, StatusArtistaCatalogo } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MusicasService } from '../musicas/musicas.service';
import { CatalogoCacheService, DIA_MS } from './catalogo-cache.service';
import { DeezerClient, DeezerFaixa } from './deezer.client';
import { ItunesClient } from './itunes.client';
import { GetSongBpmClient } from './getsongbpm.client';
import { mapearComLimite } from './http';
import {
  artistaConfiavel,
  classeDoGenero,
  classificar,
  ERRO_CONSULTA,
  Evidencias,
  normalizarTexto,
  ReputacaoArtista,
} from './filtro-gospel';

const TTL_ALBUM = 365 * DIA_MS;
const TTL_ITUNES = 30 * DIA_MS;
const TTL_BPM = 30 * DIA_MS;
const TTL_RANKING = 6 * 60 * 60 * 1000;
const CHAVE_RANKING = 'dz:ranking186';
/** Limite do Deezer: 50 req/5 s por IP. */
const CONCORRENCIA_ALBUNS = 5;
/** iTunes aceita ~20 req/min; o que passar disso fica oculto nesta busca (e entra no cache depois). */
const MAX_ITUNES_POR_BUSCA = 8;

export interface FaixaExterna {
  externoId: string;
  titulo: string;
  tituloCompleto: string;
  /** Ex.: "Ao Vivo" quando o título vem como "Bondade de Deus (Ao Vivo)". */
  versaoSugerida: string | null;
  artista: string;
  artistaId: string;
  album: string;
  capaUrl: string | null;
  capaGrandeUrl: string | null;
  duracaoSeg: number;
  previewUrl: string | null;
  link: string;
  jaNaBiblioteca: boolean;
  musicaId: number | null;
}

interface AlbumEmCache {
  genero: number;
  artistaId: string | null;
  classe: 'gospel' | 'outro' | 'sem';
}

export type FiltroCuradoria = 'bloqueado' | 'confiavel' | 'revisar';

const AUTO_CONFIAVEL: Prisma.ArtistaCatalogoWhereInput = {
  status: StatusArtistaCatalogo.automatico,
  albunsGospel: { gte: 2 },
  albunsOutros: 0,
};

function paraFaixaExterna(f: DeezerFaixa): FaixaExterna {
  const versao = f.title_version?.replace(/[()[\]]/g, '').trim();
  return {
    externoId: String(f.id),
    titulo: (f.title_short || f.title).trim(),
    tituloCompleto: f.title,
    versaoSugerida: versao || null,
    artista: f.artist.name,
    artistaId: String(f.artist.id),
    album: f.album.title,
    capaUrl: f.album.cover_medium ?? null,
    capaGrandeUrl: f.album.cover_big ?? f.album.cover_xl ?? null,
    duracaoSeg: f.duration,
    previewUrl: f.preview || null,
    link: f.link,
    jaNaBiblioteca: false,
    musicaId: null,
  };
}

@Injectable()
export class CatalogoService {
  private readonly logger = new Logger(CatalogoService.name);

  constructor(
    private prisma: PrismaService,
    private cache: CatalogoCacheService,
    private deezer: DeezerClient,
    private itunes: ItunesClient,
    private getSongBpm: GetSongBpmClient,
    private musicas: MusicasService,
  ) {}

  /** A biblioteca vem primeiro; do Deezer só o que passou no filtro gospel. */
  async buscar(q: string) {
    const termo = q.trim().slice(0, 100);
    const vazio = {
      biblioteca: [],
      externas: [] as FaixaExterna[],
      ocultas: 0,
      fonte: 'Deezer',
      indisponivel: false,
    };
    if (termo.length < 2) return vazio;

    const biblioteca = (await this.musicas.buscar(termo)).slice(0, 20);
    let faixas: DeezerFaixa[];
    try {
      faixas = await this.deezer.buscarFaixas(termo);
    } catch (erro) {
      this.logger.warn(`Busca no Deezer falhou: ${(erro as Error).message}`);
      return { ...vazio, biblioteca, indisponivel: true };
    }
    const { aprovadas, ocultas } = await this.filtrar(faixas);
    const externas = await this.marcarBiblioteca(
      aprovadas.map(paraFaixaExterna),
    );
    return {
      biblioteca,
      externas,
      ocultas,
      fonte: 'Deezer',
      indisponivel: false,
    };
  }

  /** Ranking gospel do Deezer, sem o que já está na biblioteca nem artistas bloqueados. */
  async sugestoes(): Promise<FaixaExterna[]> {
    let ranking = await this.cache.obter<FaixaExterna[]>(CHAVE_RANKING);
    if (!ranking) {
      try {
        const { aprovadas } = await this.filtrar(
          await this.deezer.rankingGospel(50),
        );
        ranking = aprovadas.map(paraFaixaExterna);
        await this.cache.guardar(CHAVE_RANKING, ranking, TTL_RANKING);
      } catch (erro) {
        this.logger.warn(
          `Ranking gospel indisponível: ${(erro as Error).message}`,
        );
        return [];
      }
    }
    const bloqueados = await this.artistasBloqueados(
      ranking.map((f) => f.artistaId),
    );
    const marcadas = await this.marcarBiblioteca(
      ranking.filter((f) => !bloqueados.has(f.artistaId)),
    );
    return marcadas.filter((f) => !f.jaNaBiblioteca).slice(0, 20);
  }

  /** Dados para pré-preencher o cadastro (só de faixas que passam no filtro). */
  async faixa(id: number) {
    let faixa: DeezerFaixa;
    try {
      faixa = await this.deezer.faixa(id);
    } catch {
      throw new ServiceUnavailableException(
        'Não foi possível consultar o Deezer agora. Tente de novo ou cadastre manualmente.',
      );
    }
    const { aprovadas } = await this.filtrar([faixa]);
    if (aprovadas.length === 0)
      throw new NotFoundException('Esta faixa não está no catálogo gospel.');
    const [externa] = await this.marcarBiblioteca([paraFaixaExterna(faixa)]);
    return {
      ...externa,
      isrc: faixa.isrc ?? null,
      sugestoes: await this.sugestaoDeBpm(externa, faixa),
    };
  }

  // ─── Curadoria (ADM) ───────────────────────────────────────────────────────

  async listarArtistas(filtro: FiltroCuradoria = 'revisar') {
    const where: Prisma.ArtistaCatalogoWhereInput =
      filtro === 'bloqueado'
        ? { status: StatusArtistaCatalogo.bloqueado }
        : filtro === 'confiavel'
          ? {
              OR: [{ status: StatusArtistaCatalogo.confiavel }, AUTO_CONFIAVEL],
            }
          : { status: StatusArtistaCatalogo.automatico, NOT: AUTO_CONFIAVEL };
    const artistas = await this.prisma.artistaCatalogo.findMany({
      where,
      orderBy: [{ atualizadoEm: 'desc' }],
      take: 200,
    });
    return artistas.map((artista) => ({
      ...artista,
      confiavelAutomatico:
        artista.status === StatusArtistaCatalogo.automatico &&
        artistaConfiavel(artista),
    }));
  }

  async definirStatus(
    id: number,
    status: StatusArtistaCatalogo,
    usuarioId: number,
  ) {
    const existe = await this.prisma.artistaCatalogo.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existe) throw new NotFoundException('Artista não encontrado.');
    const artista = await this.prisma.artistaCatalogo.update({
      where: { id },
      data: { status, atualizadoPorId: usuarioId },
    });
    await this.cache.remover(CHAVE_RANKING);
    return artista;
  }

  /** Bloqueio direto de um resultado de busca (o artista pode ainda não estar registrado). */
  async bloquear(externoId: string, nome: string, usuarioId: number) {
    const artista = await this.prisma.artistaCatalogo.upsert({
      where: { provedor_externoId: { provedor: 'deezer', externoId } },
      create: {
        externoId,
        nome,
        status: StatusArtistaCatalogo.bloqueado,
        atualizadoPorId: usuarioId,
      },
      update: {
        status: StatusArtistaCatalogo.bloqueado,
        atualizadoPorId: usuarioId,
      },
    });
    await this.cache.remover(CHAVE_RANKING);
    return artista;
  }

  // ─── Filtro ────────────────────────────────────────────────────────────────

  private async filtrar(
    faixas: DeezerFaixa[],
  ): Promise<{ aprovadas: DeezerFaixa[]; ocultas: number }> {
    if (faixas.length === 0) return { aprovadas: [], ocultas: 0 };
    await this.registrarArtistas(faixas);
    const generos = await this.generosDosAlbuns(faixas);
    const reputacoes = await this.reputacoes(
      faixas.map((f) => String(f.artist.id)),
    );

    const evidencias: Evidencias[] = faixas.map((f) => ({
      explicita: !!f.explicit_lyrics,
      generoAlbum: generos.get(f.album.id) ?? null,
      artista: reputacoes.get(String(f.artist.id)) ?? null,
    }));
    const pendentes = faixas.filter(
      (_, i) => classificar(evidencias[i]).acao === 'consultar_itunes',
    );
    const generosItunes = await this.generosNoItunes(pendentes);

    const aprovadas = faixas.filter((f, i) => {
      const decisao = classificar(evidencias[i]);
      if (decisao.acao !== 'consultar_itunes')
        return decisao.acao === 'mostrar';
      const generoItunes = generosItunes.has(f.id)
        ? generosItunes.get(f.id)
        : ERRO_CONSULTA;
      return classificar({ ...evidencias[i], generoItunes }).acao === 'mostrar';
    });
    return { aprovadas, ocultas: faixas.length - aprovadas.length };
  }

  private async registrarArtistas(faixas: DeezerFaixa[]) {
    const porId = new Map(
      faixas.map((f) => [String(f.artist.id), f.artist.name]),
    );
    await this.prisma.artistaCatalogo.createMany({
      data: [...porId].map(([externoId, nome]) => ({ externoId, nome })),
      skipDuplicates: true,
    });
  }

  private async reputacoes(
    externoIds: string[],
  ): Promise<Map<string, ReputacaoArtista>> {
    const artistas = await this.prisma.artistaCatalogo.findMany({
      where: {
        provedor: 'deezer',
        externoId: { in: [...new Set(externoIds)] },
      },
      select: {
        externoId: true,
        status: true,
        albunsGospel: true,
        albunsOutros: true,
      },
    });
    return new Map(artistas.map((a) => [a.externoId, a]));
  }

  private async artistasBloqueados(externoIds: string[]): Promise<Set<string>> {
    const bloqueados = await this.prisma.artistaCatalogo.findMany({
      where: {
        provedor: 'deezer',
        externoId: { in: [...new Set(externoIds)] },
        status: StatusArtistaCatalogo.bloqueado,
      },
      select: { externoId: true },
    });
    return new Set(bloqueados.map((a) => a.externoId));
  }

  /** Gênero de cada álbum (cache de 1 ano); falha ⇒ `null`, que o filtro trata como sem evidência. */
  private async generosDosAlbuns(
    faixas: DeezerFaixa[],
  ): Promise<Map<number, number | null>> {
    const ids = [...new Set(faixas.map((f) => f.album.id))];
    const chave = (id: number) => `dz:album:${id}`;
    const emCache = await this.cache.obterVarios<AlbumEmCache>(ids.map(chave));
    const artistasAfetados = new Set<string>();

    await mapearComLimite(
      ids.filter((id) => !emCache.has(chave(id))),
      CONCORRENCIA_ALBUNS,
      async (id) => {
        try {
          const album = await this.deezer.album(id);
          const genero =
            typeof album.genre_id === 'number' ? album.genre_id : -1;
          const valor: AlbumEmCache = {
            genero,
            artistaId: album.artist ? String(album.artist.id) : null,
            classe: classeDoGenero(genero),
          };
          await this.cache.guardar(chave(id), valor, TTL_ALBUM);
          emCache.set(chave(id), valor);
          if (valor.artistaId) artistasAfetados.add(valor.artistaId);
        } catch (erro) {
          this.logger.debug(
            `Álbum ${id} sem gênero (falha na consulta): ${(erro as Error).message}`,
          );
        }
      },
    );

    await this.recalcularReputacao([...artistasAfetados]);
    return new Map(
      ids.map((id) => [id, emCache.get(chave(id))?.genero ?? null]),
    );
  }

  /** Conta álbuns distintos já vistos de cada artista (automático = ≥ 2 gospel e 0 de outro gênero). */
  private async recalcularReputacao(artistaIds: string[]) {
    for (const artistaId of artistaIds) {
      const contar = (classe: AlbumEmCache['classe']) =>
        this.prisma.catalogoCache.count({
          where: {
            chave: { startsWith: 'dz:album:' },
            AND: [
              { valor: { path: ['artistaId'], equals: artistaId } },
              { valor: { path: ['classe'], equals: classe } },
            ],
          },
        });
      const [albunsGospel, albunsOutros] = await Promise.all([
        contar('gospel'),
        contar('outro'),
      ]);
      await this.prisma.artistaCatalogo.updateMany({
        where: { provedor: 'deezer', externoId: artistaId },
        data: { albunsGospel, albunsOutros },
      });
    }
  }

  /** Gênero no iTunes (cache de 30 dias); erros viram `ERRO_CONSULTA` e não entram no cache. */
  private async generosNoItunes(
    faixas: DeezerFaixa[],
  ): Promise<Map<number, string | null>> {
    const resultado = new Map<number, string | null>();
    if (faixas.length === 0) return resultado;
    const chave = (f: DeezerFaixa) => `it:${f.id}`;
    const emCache = await this.cache.obterVarios<{ genero: string | null }>(
      faixas.map(chave),
    );
    const consultar: DeezerFaixa[] = [];
    for (const faixa of faixas) {
      const salvo = emCache.get(chave(faixa));
      if (salvo) resultado.set(faixa.id, salvo.genero);
      else consultar.push(faixa);
    }

    await mapearComLimite(
      consultar.slice(0, MAX_ITUNES_POR_BUSCA),
      3,
      async (faixa) => {
        try {
          const genero = await this.itunes.generoDaFaixa(
            faixa.title_short || faixa.title,
            faixa.artist.name,
          );
          await this.cache.guardar(chave(faixa), { genero }, TTL_ITUNES);
          resultado.set(faixa.id, genero);
        } catch {
          resultado.set(faixa.id, ERRO_CONSULTA);
        }
      },
    );
    return resultado;
  }

  private async marcarBiblioteca(
    externas: FaixaExterna[],
  ): Promise<FaixaExterna[]> {
    if (externas.length === 0) return externas;
    const [porExterno, porTitulo] = await Promise.all([
      this.prisma.musica.findMany({
        where: {
          origem: 'deezer',
          externoId: { in: externas.map((e) => e.externoId) },
        },
        select: { id: true, externoId: true },
      }),
      this.prisma.musica.findMany({
        where: {
          titulo: {
            in: [...new Set(externas.map((e) => e.titulo))],
            mode: 'insensitive',
          },
        },
        select: { id: true, titulo: true, artista: true },
      }),
    ]);
    const idPorExterno = new Map(porExterno.map((m) => [m.externoId, m.id]));
    return externas.map((externa) => {
      const mesmoNome = porTitulo.find(
        (m) =>
          normalizarTexto(m.titulo) === normalizarTexto(externa.titulo) &&
          normalizarTexto(m.artista) === normalizarTexto(externa.artista),
      );
      const musicaId =
        idPorExterno.get(externa.externoId) ?? mesmoNome?.id ?? null;
      return { ...externa, jaNaBiblioteca: musicaId !== null, musicaId };
    });
  }

  /** BPM/tom como sugestão ("confira"): GetSongBPM se houver chave; senão o BPM do Deezer, se existir. */
  private async sugestaoDeBpm(externa: FaixaExterna, faixa: DeezerFaixa) {
    if (this.getSongBpm.ativo) {
      const chave = `gsb:${normalizarTexto(externa.titulo)}|${normalizarTexto(externa.artista)}`;
      let salvo = await this.cache.obter<{ sugestao: unknown }>(chave);
      if (!salvo) {
        try {
          salvo = {
            sugestao: await this.getSongBpm.sugerir(
              externa.titulo,
              externa.artista,
            ),
          };
          await this.cache.guardar(chave, salvo, TTL_BPM);
        } catch (erro) {
          this.logger.warn(`GetSongBPM falhou: ${(erro as Error).message}`);
        }
      }
      if (salvo?.sugestao) return salvo.sugestao;
    }
    return faixa.bpm && faixa.bpm > 0
      ? { bpm: Math.round(faixa.bpm), fonte: 'Deezer', link: faixa.link }
      : null;
  }
}
