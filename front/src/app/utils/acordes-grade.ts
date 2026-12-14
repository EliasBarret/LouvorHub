/**
 * Monta a grade por compasso (4/4) a partir dos trechos de acorde e das batidas detectadas.
 * O worker não identifica o tempo forte: a primeira batida é tratada como início de compasso.
 */

export interface TrechoAcorde {
  inicio: number;
  fim: number;
  acorde: string;
}

export interface AcordeNoCompasso {
  acorde: string;
  /** Onde o acorde começa dentro do compasso (para pular até ele). */
  inicio: number;
}

export interface Compasso {
  indice: number;
  inicio: number;
  fim: number;
  acordes: AcordeNoCompasso[];
  /** Instantes das batidas deste compasso (para o indicador de pulso). */
  batidas: number[];
}

const BATIDAS_POR_COMPASSO = 4;
/** Acorde que ocupa menos que isso do compasso não aparece nele (é passagem). */
const FRACAO_MINIMA = 0.25;
const MAX_ACORDES_POR_COMPASSO = 4;
/** Sem batidas nem BPM, a grade usa blocos fixos. */
const COMPASSO_PADRAO_SEG = 2;

/** Último índice com `inicio <= t` (busca binária); -1 antes do primeiro. */
export function indiceNoTempo(lista: readonly { inicio: number }[], t: number): number {
  let baixo = 0;
  let alto = lista.length - 1;
  let achado = -1;
  while (baixo <= alto) {
    const meio = (baixo + alto) >> 1;
    if (lista[meio].inicio <= t) {
      achado = meio;
      baixo = meio + 1;
    } else {
      alto = meio - 1;
    }
  }
  return achado;
}

function limitesDosCompassos(batidas: readonly number[], bpm: number | null, duracao: number): number[] {
  const validas = batidas.filter((b) => b >= 0 && b < duracao);
  if (validas.length >= BATIDAS_POR_COMPASSO * 2) {
    const intervalo = (validas[validas.length - 1] - validas[0]) / (validas.length - 1);
    const compasso = intervalo * BATIDAS_POR_COMPASSO;
    const limites: number[] = [];
    // Anacruse: trecho antes da primeira batida vira um compasso próprio se tiver tamanho.
    if (validas[0] >= Math.min(0.5, compasso / 2)) limites.push(0);
    for (let i = 0; i < validas.length; i += BATIDAS_POR_COMPASSO) limites.push(validas[i]);
    while (limites[limites.length - 1] + compasso < duracao) {
      limites.push(limites[limites.length - 1] + compasso);
    }
    return limites;
  }
  const compasso = bpm && bpm > 0 ? (60 / bpm) * BATIDAS_POR_COMPASSO : COMPASSO_PADRAO_SEG;
  const limites: number[] = [];
  for (let t = 0; t < duracao; t += compasso) limites.push(t);
  return limites;
}

export function montarCompassos(
  trechos: readonly TrechoAcorde[],
  batidas: readonly number[] | null,
  bpm: number | null,
  duracao?: number | null,
): Compasso[] {
  const fimDaMusica = Math.max(duracao ?? 0, trechos.length ? trechos[trechos.length - 1].fim : 0);
  if (fimDaMusica <= 0) return [];
  const limites = limitesDosCompassos(batidas ?? [], bpm, fimDaMusica);
  const batidasOrdenadas = batidas ?? [];

  return limites.map((inicio, indice) => {
    const fim = limites[indice + 1] ?? fimDaMusica;
    const tamanho = fim - inicio;
    const sobrepostos = trechos
      .map((t) => ({ t, sobra: Math.min(fim, t.fim) - Math.max(inicio, t.inicio) }))
      .filter((x) => x.sobra > 0);
    let escolhidos = sobrepostos.filter((x) => x.sobra >= tamanho * FRACAO_MINIMA);
    if (!escolhidos.length && sobrepostos.length) {
      escolhidos = [sobrepostos.reduce((a, b) => (b.sobra > a.sobra ? b : a))];
    }
    const acordes: AcordeNoCompasso[] = [];
    for (const { t } of escolhidos) {
      if (acordes[acordes.length - 1]?.acorde === t.acorde) continue;
      acordes.push({ acorde: t.acorde, inicio: acordes.length ? Math.max(inicio, t.inicio) : inicio });
    }
    return {
      indice,
      inicio,
      fim,
      acordes: acordes.slice(0, MAX_ACORDES_POR_COMPASSO),
      batidas: batidasOrdenadas.filter((b) => b >= inicio && b < fim),
    };
  });
}

/** Índice do acorde ativo dentro do compasso. */
export function acordeAtivoNoCompasso(compasso: Compasso, t: number): number {
  return Math.max(0, indiceNoTempo(compasso.acordes, t));
}

export function formatarTempo(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
