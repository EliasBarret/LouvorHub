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
