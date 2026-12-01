import { isoDataCulto } from '../common/utils/data-culto';

export type StatusDisponibilidade =
  | 'disponivel'
  | 'indisponivel'
  | 'escalado_no_dia';

export interface DisponibilidadeMembro {
  usuarioId: number;
  status: StatusDisponibilidade;
  /** Motivo informado pela pessoa (só para quem monta a escala). */
  motivo: string | null;
  /** Período da indisponibilidade ou culto em que já está escalada no dia. */
  detalhe: string | null;
  /** Quantas vezes foi escalada no período de análise (presenças recusadas não contam). */
  escalasNoPeriodo: number;
  /** Última escala dentro do período de análise (AAAA-MM-DD). */
  ultimaEscala: string | null;
}

export interface EntradaDisponibilidade {
  membros: number[];
  indisponibilidades: {
    usuarioId: number;
    dataInicio: Date;
    dataFim: Date;
    motivo: string | null;
  }[];
  conflitosNoDia: {
    usuarioId: number;
    repertorioNome: string;
    horario: string | null;
  }[];
  escalasNoPeriodo: { usuarioId: number; dataCulto: Date }[];
}

const dataCurta = (data: Date) => {
  const [, mes, dia] = isoDataCulto(data).split('-');
  return `${dia}/${mes}`;
};

/** Junta indisponibilidades, escalas do mesmo dia e histórico recente de cada membro. */
export function montarDisponibilidade(
  entrada: EntradaDisponibilidade,
): DisponibilidadeMembro[] {
  const indisponibilidadePorUsuario = new Map(
    entrada.indisponibilidades.map((indisponibilidade) => [
      indisponibilidade.usuarioId,
      indisponibilidade,
    ]),
  );
  const conflitoPorUsuario = new Map(
    entrada.conflitosNoDia.map((conflito) => [conflito.usuarioId, conflito]),
  );
  const historico = new Map<number, { total: number; ultima: string | null }>();
  for (const { usuarioId, dataCulto } of entrada.escalasNoPeriodo) {
    const atual = historico.get(usuarioId) ?? { total: 0, ultima: null };
    const data = isoDataCulto(dataCulto);
    atual.total++;
    if (!atual.ultima || data > atual.ultima) atual.ultima = data;
    historico.set(usuarioId, atual);
  }

  return entrada.membros.map((usuarioId): DisponibilidadeMembro => {
    const resumo = historico.get(usuarioId);
    const base = {
      usuarioId,
      motivo: null,
      detalhe: null,
      escalasNoPeriodo: resumo?.total ?? 0,
      ultimaEscala: resumo?.ultima ?? null,
    };
    const indisponibilidade = indisponibilidadePorUsuario.get(usuarioId);
    if (indisponibilidade) {
      return {
        ...base,
        status: 'indisponivel',
        motivo: indisponibilidade.motivo,
        detalhe: `${dataCurta(indisponibilidade.dataInicio)} a ${dataCurta(indisponibilidade.dataFim)}`,
      };
    }
    const conflito = conflitoPorUsuario.get(usuarioId);
    if (conflito) {
      return {
        ...base,
        status: 'escalado_no_dia',
        detalhe: conflito.horario
          ? `${conflito.repertorioNome} · ${conflito.horario}`
          : conflito.repertorioNome,
      };
    }
    return { ...base, status: 'disponivel' };
  });
}
