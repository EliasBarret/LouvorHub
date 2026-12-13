import { MusicaComEquipe } from './escalacao-diff';

/** Música enviada pelo formulário, com o responsável por conduzi-la. */
export interface MusicaComConducao extends MusicaComEquipe {
  /** `undefined` mantém o que estava gravado; `null` tira a condução. */
  conducaoId?: number | null;
}

/** Todas as pessoas escaladas na música, cantando ou tocando. */
export function escaladosNaMusica(musica: MusicaComEquipe): Set<number> {
  return new Set([
    ...(musica.cantores ?? []),
    ...(musica.musicos ?? []).map((musico) => musico.usuarioId),
  ]);
}

/**
 * Condução que será gravada para a música. Só conduz quem está escalado nela.
 * Telas que não conhecem o campo (formulário clássico) não o enviam: a condução
 * anterior é mantida enquanto a pessoa continuar na música.
 *
 * @returns o id de quem conduz, `null` sem condução, ou `'invalida'` quando o
 * formulário pediu alguém que não está na equipe da música.
 */
export function resolverConducao(
  musica: MusicaComConducao,
  anterior?: number | null,
): number | null | 'invalida' {
  const escalados = escaladosNaMusica(musica);
  if (musica.conducaoId === undefined) {
    return anterior != null && escalados.has(anterior) ? anterior : null;
  }
  if (musica.conducaoId === null) return null;
  return escalados.has(musica.conducaoId) ? musica.conducaoId : 'invalida';
}
