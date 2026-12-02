import { TipoMusica } from '@prisma/client';

export interface Referencia {
  descricao: string;
  url: string;
}

interface ReferenciaEntrada {
  descricao?: string;
  url: string;
}

/** Campos de `Musica` que espelham a versão principal (lidos pelas telas antigas). */
export interface CamposLegados {
  tom?: string;
  tomFeminino?: string;
  bpm?: number;
  tipos?: TipoMusica[];
  linkYoutube?: string;
  linkSpotify?: string;
}

export interface VersaoEntrada extends CamposLegados {
  id?: number;
  nome?: string;
  principal?: boolean;
  duracaoSeg?: number | null;
  linkCifra?: string;
  referencias?: ReferenciaEntrada[];
  observacoes?: string;
}

export interface VersaoNormalizada {
  id?: number;
  nome: string;
  principal: boolean;
  tom: string;
  tomFeminino: string;
  bpm: number;
  duracaoSeg: number | null;
  tipos: TipoMusica[];
  linkYoutube: string;
  linkSpotify: string;
  linkCifra: string;
  referencias: Referencia[];
  observacoes: string;
  ordem: number;
}

export const NOME_VERSAO_PADRAO = 'Original';

/**
 * Sem `versoes`, monta a "Original" a partir dos campos antigos (telas que ainda não
 * conhecem versões). Garante exatamente uma principal: a marcada, ou a primeira.
 */
export function normalizarVersoes(
  dto: CamposLegados & {
    versoes?: VersaoEntrada[];
    duracaoSeg?: number | null;
  },
): VersaoNormalizada[] {
  const entradas: VersaoEntrada[] = dto.versoes?.length
    ? dto.versoes
    : [{ ...dto, nome: NOME_VERSAO_PADRAO, principal: true }];
  const principal = Math.max(
    entradas.findIndex((v) => v.principal),
    0,
  );
  return entradas.map((v, i) => ({
    ...(v.id !== undefined && { id: v.id }),
    nome: v.nome?.trim() || (i === 0 ? NOME_VERSAO_PADRAO : `Versão ${i + 1}`),
    principal: i === principal,
    tom: v.tom?.trim() ?? '',
    tomFeminino: v.tomFeminino?.trim() ?? '',
    bpm: v.bpm ?? 0,
    duracaoSeg: v.duracaoSeg ?? null,
    tipos: v.tipos ?? [],
    linkYoutube: v.linkYoutube?.trim() ?? '',
    linkSpotify: v.linkSpotify?.trim() ?? '',
    linkCifra: v.linkCifra?.trim() ?? '',
    referencias: (v.referencias ?? [])
      .map((r) => ({
        descricao: r.descricao?.trim() ?? '',
        url: r.url?.trim() ?? '',
      }))
      .filter((r) => r.url),
    observacoes: v.observacoes?.trim() ?? '',
    ordem: i,
  }));
}

export function espelhoDaPrincipal(
  versoes: VersaoNormalizada[],
): Required<CamposLegados> {
  const principal = versoes.find((v) => v.principal) ?? versoes[0];
  return {
    tom: principal?.tom ?? '',
    tomFeminino: principal?.tomFeminino ?? '',
    bpm: principal?.bpm ?? 0,
    tipos: principal?.tipos ?? [],
    linkYoutube: principal?.linkYoutube ?? '',
    linkSpotify: principal?.linkSpotify ?? '',
  };
}

/** Só os campos antigos que vieram no corpo (PUT parcial das telas antigas). */
export function camposLegadosInformados(dto: CamposLegados): CamposLegados {
  const campos: (keyof CamposLegados)[] = [
    'tom',
    'tomFeminino',
    'bpm',
    'tipos',
    'linkYoutube',
    'linkSpotify',
  ];
  return Object.fromEntries(
    campos
      .filter((campo) => dto[campo] !== undefined)
      .map((campo) => [campo, dto[campo]]),
  ) as CamposLegados;
}
