import { HttpErrorResponse } from '@angular/common/http';
import { Musica, MusicaVersao, TipoMusica } from '../../models';

export const TIPOS_MUSICA: { valor: TipoMusica; rotulo: string }[] = [
  { valor: 'Abertura', rotulo: 'Abertura' },
  { valor: 'Adoracao', rotulo: 'Adoração' },
  { valor: 'Solo', rotulo: 'Solo' },
  { valor: 'Ofertorio', rotulo: 'Ofertório' },
  { valor: 'DistribuicaoElementos', rotulo: 'Distribuição dos Elementos' },
  { valor: 'Apelo', rotulo: 'Apelo' },
];

/** Mesmos rótulos aceitos pelo back (`TRECHOS` em back/src/musicas/medley.ts). */
export const TRECHOS = ['Completa', 'Só refrão', 'Refrão + ponte', 'Até o 1º refrão', 'Só a ponte', 'Final'] as const;
export type Trecho = (typeof TRECHOS)[number];

/** Tons de reserva caso GET /musicas/tons falhe. */
export const TONS_PADRAO = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function versaoPrincipal(musica: Pick<Musica, 'versoes'>): MusicaVersao | undefined {
  return musica.versoes?.find((v) => v.principal) ?? musica.versoes?.[0];
}

/** Tom da versão principal (os campos antigos espelham a principal). */
export function tomDaMusica(musica: Musica): string {
  return versaoPrincipal(musica)?.tom || musica.tom || musica.tomFeminino || '';
}

export function rotulosDosTipos(tipos: TipoMusica[]): string {
  return tipos.map((tipo) => TIPOS_MUSICA.find((t) => t.valor === tipo)?.rotulo ?? tipo).join(', ');
}

/** 245 → "4:05" */
export function formatarDuracao(segundos: number | null | undefined): string {
  if (!segundos) return '';
  const minutos = Math.floor(segundos / 60);
  return `${minutos}:${String(segundos % 60).padStart(2, '0')}`;
}

/** "4:05" ou "245" → 245; vazio ou inválido → undefined. */
export function lerDuracao(texto: string): number | undefined {
  const limpo = texto.trim();
  if (!limpo) return undefined;
  const partes = limpo.split(':');
  if (partes.length === 2) {
    const [m, s] = partes.map(Number);
    if (Number.isInteger(m) && Number.isInteger(s) && s >= 0 && s < 60 && m >= 0) return m * 60 + s;
    return undefined;
  }
  const total = Number(limpo);
  return Number.isInteger(total) && total >= 0 ? total : undefined;
}

export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Mensagem do back (`{ mensagem }`) ou a padrão. */
export function mensagemDeErro(erro: unknown, padrao: string): string {
  if (erro instanceof HttpErrorResponse) {
    if (erro.status === 0) return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
    const mensagem = (erro.error as { mensagem?: unknown } | null)?.mensagem;
    if (typeof mensagem === 'string' && mensagem.trim()) return mensagem;
  }
  return padrao;
}

/** Id da música existente que o back devolve no 409 "já está na biblioteca". */
export function musicaExistente(erro: unknown): number | null {
  if (!(erro instanceof HttpErrorResponse) || erro.status !== 409) return null;
  const id = (erro.error as { data?: { musicaId?: unknown } } | null)?.data?.musicaId;
  return typeof id === 'number' ? id : null;
}
