import { EscalaNoPeriodo } from '../../../models';

/** Limite do backend: o período pode ter no máximo 366 dias (contando o primeiro e o último). */
export const MAXIMO_DIAS = 366;

const DIA_MS = 86_400_000;
const FORMATO_ISO = /^\d{4}-\d{2}-\d{2}$/;

const calendarioBrasilia = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const emMs = (iso: string): number => {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return Date.UTC(ano, mes - 1, dia);
};

/** O backend valida "hoje" no fuso de Brasília; usar o mesmo evita divergência perto da meia-noite. */
export function hojeIso(agora: Date = new Date()): string {
  const partes = new Map(
    calendarioBrasilia.formatToParts(agora).map(({ type, value }): [string, string] => [type, value]),
  );
  return `${partes.get('year')}-${partes.get('month')}-${partes.get('day')}`;
}

/** AAAA-MM-DD que existe no calendário. */
export function dataValida(iso: string): boolean {
  return FORMATO_ISO.test(iso) && new Date(emMs(iso)).toISOString().slice(0, 10) === iso;
}

export function somarDias(iso: string, dias: number): string {
  return new Date(emMs(iso) + dias * DIA_MS).toISOString().slice(0, 10);
}

/** Quantidade de dias do período, contando o primeiro e o último. */
export function diasNoPeriodo(inicio: string, fim: string): number {
  return Math.round((emMs(fim) - emMs(inicio)) / DIA_MS) + 1;
}

/** '10/01/2027' (um dia), '24/12 a 27/12/2026' ou '28/12/2026 a 03/01/2027' (anos diferentes). */
export function formatarIntervalo(inicio: string, fim: string): string {
  const [anoInicio, mesInicio, diaInicio] = inicio.split('-');
  const [anoFim, mesFim, diaFim] = fim.split('-');
  const dataFim = `${diaFim}/${mesFim}/${anoFim}`;
  if (inicio === fim) return dataFim;
  const dataInicio = anoInicio === anoFim ? `${diaInicio}/${mesInicio}` : `${diaInicio}/${mesInicio}/${anoInicio}`;
  return `${dataInicio} a ${dataFim}`;
}

/** '13/12 às 19:00' (ou só '13/12' quando a escala não tem horário). */
export function rotuloDaEscala(escala: EscalaNoPeriodo): string {
  const [, mes, dia] = escala.dataCulto.split('-');
  return escala.horario ? `${dia}/${mes} às ${escala.horario}` : `${dia}/${mes}`;
}

export interface RegrasPeriodo {
  hoje: string;
  /** Primeira data que "De" aceita; ao editar um período em andamento, é o início original. */
  inicioMinimo: string;
}

/**
 * Mesmas regras do backend. Devolve o motivo da recusa, ou '' quando o período está
 * válido ou ainda incompleto.
 */
export function validarPeriodo(inicio: string, fim: string, { hoje, inicioMinimo }: RegrasPeriodo): string {
  if (!inicio || !fim) return '';
  if (!dataValida(inicio) || !dataValida(fim)) return 'Informe datas válidas.';
  if (fim < inicio) return 'A data final não pode ser anterior à inicial.';
  if (inicio < inicioMinimo) return 'A data inicial não pode ser anterior a hoje.';
  if (fim < hoje) return 'Esse período já passou.';
  if (diasNoPeriodo(inicio, fim) > MAXIMO_DIAS) return 'O período pode ter no máximo um ano.';
  return '';
}
