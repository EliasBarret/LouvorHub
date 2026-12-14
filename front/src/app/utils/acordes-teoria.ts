/**
 * Transposição, capotraste e simplificação de acordes — tudo no front, sem chamar o back.
 * Formato aceito (o mesmo que o back valida): "N" (sem acorde) ou raiz + qualidade + baixo opcional.
 */

const SUSTENIDOS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BEMOIS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
/** Grafia usual de cada tom maior (Bb em vez de A#, F# em vez de Gb). */
const NOMES_TOM_MAIOR = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOMES_TOM_MENOR = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];
/** Tons escritos com bemóis (os demais usam sustenidos). */
const TONS_BEMOL = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);

const ACORDE = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/;

export const SEM_ACORDE = 'N';

export interface PartesAcorde {
  raiz: string;
  /** 'm' quando menor ('m7' vira raiz + 'm' + extensão '7'). */
  menor: boolean;
  /** O que vem depois da raiz (e do "m"): '7', 'maj7', 'sus4', 'add9'… */
  extensao: string;
  baixo: string | null;
}

export function indiceNota(nota: string): number {
  const i = SUSTENIDOS.indexOf(nota);
  return i >= 0 ? i : BEMOIS.indexOf(nota);
}

const mod12 = (n: number) => ((n % 12) + 12) % 12;

export function partesDoAcorde(acorde: string): PartesAcorde | null {
  const m = ACORDE.exec(acorde);
  if (!m || indiceNota(m[1]) < 0) return null;
  const qualidade = m[2];
  const menor = qualidade.startsWith('m') && !qualidade.startsWith('maj');
  return { raiz: m[1], menor, extensao: menor ? qualidade.slice(1) : qualidade, baixo: m[3] ?? null };
}

/** Tom transposto, com a grafia usual (G + 3 → Bb; Em + 2 → F#m). */
export function transporTom(tom: string, semitons: number): string {
  const menor = tom.endsWith('m');
  const raiz = menor ? tom.slice(0, -1) : tom;
  const i = indiceNota(raiz);
  if (i < 0) return tom;
  return (menor ? NOMES_TOM_MENOR : NOMES_TOM_MAIOR)[mod12(i + semitons)];
}

export function usaBemois(tom: string): boolean {
  return TONS_BEMOL.has(tom);
}

/** Transpõe raiz e baixo (D/F# + 2 → E/G#). `bemois` escolhe a grafia das notas alteradas. */
export function transporAcorde(acorde: string, semitons: number, bemois = false): string {
  if (acorde === SEM_ACORDE) return acorde;
  const m = ACORDE.exec(acorde);
  if (!m) return acorde;
  const nomes = bemois ? BEMOIS : SUSTENIDOS;
  const nota = (n: string) => {
    const i = indiceNota(n);
    return i < 0 ? n : nomes[mod12(i + semitons)];
  };
  return nota(m[1]) + m[2] + (m[3] ? `/${nota(m[3])}` : '');
}

/** Só a tríade: tira 7ª, 9ª, sus, inversões… (mantém menor e diminuto). */
export function simplificarAcorde(acorde: string): string {
  const partes = partesDoAcorde(acorde);
  if (!partes) return acorde;
  if (partes.menor) return `${partes.raiz}m`;
  return partes.raiz + (partes.extensao.startsWith('dim') ? 'dim' : '');
}

export interface OpcoesExibicao {
  /** Tom detectado da música (decide sustenido × bemol). */
  tomOriginal: string | null;
  transposicao: number;
  capotraste: number;
  simplificar: boolean;
}

/**
 * O que o músico vê: o acorde soando no tom escolhido (transposição) e tocado na forma
 * de quem está com capotraste (forma = som − capo).
 */
export function acordeExibido(acorde: string, opcoes: OpcoesExibicao): string {
  if (acorde === SEM_ACORDE) return acorde;
  const deslocamento = opcoes.transposicao - opcoes.capotraste;
  const tomDaForma = opcoes.tomOriginal ? transporTom(opcoes.tomOriginal, deslocamento) : null;
  let resultado = transporAcorde(acorde, deslocamento, tomDaForma ? usaBemois(tomDaForma) : false);
  if (opcoes.simplificar) resultado = simplificarAcorde(resultado);
  return resultado;
}
