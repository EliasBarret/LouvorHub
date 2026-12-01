/** Uso de cada música nos repertórios de uma igreja (quando e quantas vezes foi tocada). */
export interface UsoMusica {
  musicaId: number;
  /** Último culto já realizado com a música (AAAA-MM-DD). */
  ultimaVez: string | null;
  /** Próximo culto já agendado com a música (AAAA-MM-DD). */
  proximaVez: string | null;
  /** Quantas vezes foi tocada entre o início do período de análise e hoje. */
  vezesNoPeriodo: number;
}

export interface RegistroUso {
  musicaId: number;
  dataCulto: Date;
}

const iso = (data: Date) => data.toISOString().slice(0, 10);

export function menosMeses(data: Date, meses: number): Date {
  const resultado = new Date(data);
  resultado.setUTCMonth(resultado.getUTCMonth() - meses);
  return resultado;
}

export function agregarUsoMusicas(
  registros: RegistroUso[],
  hoje: Date,
  inicioPeriodo: Date,
): UsoMusica[] {
  const hojeIso = iso(hoje);
  const inicioIso = iso(inicioPeriodo);
  const porMusica = new Map<number, UsoMusica>();

  for (const { musicaId, dataCulto } of registros) {
    const data = iso(dataCulto);
    const uso = porMusica.get(musicaId) ?? {
      musicaId,
      ultimaVez: null,
      proximaVez: null,
      vezesNoPeriodo: 0,
    };
    if (data <= hojeIso) {
      if (!uso.ultimaVez || data > uso.ultimaVez) uso.ultimaVez = data;
      if (data >= inicioIso) uso.vezesNoPeriodo++;
    } else if (!uso.proximaVez || data < uso.proximaVez) {
      uso.proximaVez = data;
    }
    porMusica.set(musicaId, uso);
  }

  return [...porMusica.values()];
}
