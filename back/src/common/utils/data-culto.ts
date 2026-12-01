const calendarioBrasilia = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getHojeDataCulto(): Date {
  // dataCulto guarda a data de calendario em UTC, nao o instante do culto.
  return new Date(`${calendarioBrasilia.format(new Date())}T00:00:00.000Z`);
}

/** Data de calendário (AAAA-MM-DD) de um `dataCulto`. */
export function isoDataCulto(dataCulto: Date): string {
  return dataCulto.toISOString().slice(0, 10);
}

/** Converte AAAA-MM-DD em data de calendário (UTC). Devolve null se não existir no calendário. */
export function parseDataIso(valor: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const data = new Date(`${valor}T00:00:00.000Z`);
  return Number.isNaN(data.getTime()) || isoDataCulto(data) !== valor ? null : data;
}

export function somarDias(data: Date, dias: number): Date {
  const resultado = new Date(data);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado;
}

/** Data de calendário no formato brasileiro, sem depender do fuso do servidor. */
export function formatarDataCulto(dataCulto: Date): string {
  const [ano, mes, dia] = isoDataCulto(dataCulto).split('-');
  return `${dia}/${mes}/${ano}`;
}

/**
 * Instante em que o culto começa. O Brasil não tem mais horário de verão, então
 * Brasília é sempre UTC-3. Sem horário, vale o fim do dia.
 */
export function getInicioCulto(dataCulto: Date, horario?: string | null): Date {
  const hora = horario && /^\d{2}:\d{2}$/.test(horario) ? horario : '23:59';
  return new Date(`${isoDataCulto(dataCulto)}T${hora}:00-03:00`);
}
