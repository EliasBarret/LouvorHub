/**
 * Filtro anti-secular ("fail closed"): uma faixa só aparece com evidência positiva de
 * que é do meio gospel. Erro, timeout ou falta de dados ⇒ oculta.
 */

/** "Música Religiosa" no Deezer (gênero do álbum). */
export const GENERO_DEEZER_RELIGIOSO = 186;

export type StatusArtista = 'automatico' | 'confiavel' | 'bloqueado';

export interface ReputacaoArtista {
  status: StatusArtista;
  albunsGospel: number;
  albunsOutros: number;
}

export const ERRO_CONSULTA = 'erro' as const;

export interface Evidencias {
  explicita?: boolean;
  /** Gênero do álbum no Deezer; `null` = não foi possível consultar. */
  generoAlbum: number | null;
  artista?: ReputacaoArtista | null;
  /** `undefined` = ainda não consultado; `null` = sem resultado; `ERRO_CONSULTA` = falhou. */
  generoItunes?: string | null;
}

export type Motivo =
  | 'artista_bloqueado'
  | 'letra_explicita'
  | 'album_gospel'
  | 'artista_confiavel'
  | 'itunes_gospel'
  | 'sem_evidencia'
  | 'erro_consulta';

export interface Decisao {
  acao: 'mostrar' | 'ocultar' | 'consultar_itunes';
  motivo: Motivo;
}

export const normalizarTexto = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

/** "Música religiosa", "Gospel", "Cristã e gospel", "Christian & Gospel"… */
export function generoReligioso(genero: string | null | undefined): boolean {
  if (!genero) return false;
  return /(gospel|religios|crista|cristao|christian|worship)/.test(
    normalizarTexto(genero),
  );
}

/** Confiável pelo ADM, ou automático: ≥ 2 álbuns "Música Religiosa" e nenhum de outro gênero. */
export function artistaConfiavel(
  artista: ReputacaoArtista | null | undefined,
): boolean {
  if (!artista) return false;
  if (artista.status === 'confiavel') return true;
  return (
    artista.status === 'automatico' &&
    artista.albunsGospel >= 2 &&
    artista.albunsOutros === 0
  );
}

/** Álbum sem gênero (-1/0) não conta contra o artista; só gêneros reais diferentes de 186. */
export function classeDoGenero(
  generoId: number | null,
): 'gospel' | 'outro' | 'sem' {
  if (generoId === GENERO_DEEZER_RELIGIOSO) return 'gospel';
  return generoId !== null && generoId > 0 ? 'outro' : 'sem';
}

export function classificar(e: Evidencias): Decisao {
  if (e.artista?.status === 'bloqueado')
    return { acao: 'ocultar', motivo: 'artista_bloqueado' };
  if (e.explicita) return { acao: 'ocultar', motivo: 'letra_explicita' };
  if (e.generoAlbum === GENERO_DEEZER_RELIGIOSO)
    return { acao: 'mostrar', motivo: 'album_gospel' };
  if (artistaConfiavel(e.artista))
    return { acao: 'mostrar', motivo: 'artista_confiavel' };
  if (e.generoItunes === undefined)
    return { acao: 'consultar_itunes', motivo: 'sem_evidencia' };
  if (e.generoItunes !== ERRO_CONSULTA && generoReligioso(e.generoItunes)) {
    return { acao: 'mostrar', motivo: 'itunes_gospel' };
  }
  return {
    acao: 'ocultar',
    motivo:
      e.generoItunes === ERRO_CONSULTA || e.generoAlbum === null
        ? 'erro_consulta'
        : 'sem_evidencia',
  };
}
