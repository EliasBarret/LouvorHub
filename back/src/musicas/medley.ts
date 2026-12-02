export const TRECHOS = [
  'Completa',
  'Só refrão',
  'Refrão + ponte',
  'Até o 1º refrão',
  'Só a ponte',
  'Final',
] as const;

/** Medley tem no mínimo 2 partes e nenhum máximo; a mesma música pode repetir. */
export const MIN_PARTES_MEDLEY = 2;

export interface ParteEntrada {
  musicaId: number;
  versaoId?: number | null;
  tom?: string | null;
  trecho?: string | null;
}

export interface MusicaDaParte {
  id: number;
  titulo: string;
  formato: string;
  versoes: { id: number }[];
}

/** Devolve a mensagem de erro, ou `null` se as partes são válidas. */
export function validarPartes(
  partes: ParteEntrada[],
  encontradas: MusicaDaParte[],
  medleyId?: number,
): string | null {
  if (partes.length < MIN_PARTES_MEDLEY)
    return `Um medley precisa de pelo menos ${MIN_PARTES_MEDLEY} músicas.`;
  const porId = new Map(encontradas.map((m) => [m.id, m]));
  for (const parte of partes) {
    const musica = porId.get(parte.musicaId);
    if (!musica) return `Música #${parte.musicaId} não encontrada.`;
    if (medleyId !== undefined && musica.id === medleyId)
      return 'Um medley não pode conter ele mesmo.';
    if (musica.formato === 'medley')
      return `"${musica.titulo}" já é um medley e não pode ser parte de outro.`;
    if (
      parte.versaoId &&
      !musica.versoes.some((v) => v.id === parte.versaoId)
    ) {
      return `A versão escolhida não pertence a "${musica.titulo}".`;
    }
  }
  return null;
}

const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

/** "A + B + C" sem repetir nomes (o medley pode voltar a uma música). */
export function tituloSugerido(titulos: string[]): string {
  const vistos = new Set<string>();
  return titulos
    .filter((titulo) => {
      const chave = normalizar(titulo);
      if (!chave || vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    })
    .map((titulo) => titulo.trim())
    .join(' + ');
}

/** Tons na ordem em que são tocados (ex.: D → G → A → D). */
export function sequenciaDeTons(tons: (string | null | undefined)[]): string[] {
  return tons.map((tom) => tom?.trim() || '?');
}
