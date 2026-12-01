import { isoDataCulto } from '../common/utils/data-culto';

export type EstrategiaEquipe = 'equilibrada' | 'rodizio' | 'manter_base';
export type EstrategiaMusicas = 'rodizio' | 'mais_tocadas' | 'equilibrio';

/** Momentos do culto na ordem em que costumam acontecer. */
export const ORDEM_MOMENTOS = [
  'Pré-culto',
  'Abertura',
  'Adorações',
  'Ofertório',
  'Solo',
  'Apelo',
  'Distribuição dos Elementos',
  'Pós Ceia',
  'EBD',
  'Encerramento',
];

/** Tipos de música aceitos em cada momento. Músicas sem tipo valem como adoração. */
const TIPOS_DO_MOMENTO: Record<string, string[]> = {
  Abertura: ['Abertura'],
  Adorações: ['Adoracao'],
  Ofertório: ['Ofertorio'],
  Solo: ['Solo'],
  Apelo: ['Apelo'],
  'Distribuição dos Elementos': ['DistribuicaoElementos'],
};
const TIPOS_PADRAO = ['Adoracao'];

/** Grande o bastante para trocar a escolha anterior sempre que houver outra opção. */
const PENALIDADE_SUGESTAO_ANTERIOR = 1000;
const PENALIDADE_RECUSA = 2;
const ALTERNATIVAS = 3;
const SEMANA_EM_DIAS = 7;

export interface ParametrosGeracao {
  /** AAAA-MM-DD */
  data: string;
  estrategiaEquipe: EstrategiaEquipe;
  estrategiaMusicas: EstrategiaMusicas;
  /** Quantas pessoas por função ('Vocal', 'Violão'…). */
  vagas: Record<string, number>;
  /** Quantas músicas por momento. */
  momentos: Record<string, number>;
  evitarSemanas: number;
  periodoMeses: number;
}

export interface MusicaCandidata {
  musicaId: number;
  titulo: string;
  artista: string;
  tom: string;
  tipos: string[];
  /** Datas (AAAA-MM-DD) dos cultos em que foi usada, inclusive os já agendados. */
  datasDeUso: string[];
  /** Fração (0 a 1) das respostas da igreja que disseram "conheço"; null se ninguém respondeu. */
  fracaoConhece: number | null;
}

export interface MembroCandidato {
  usuarioId: number;
  nome: string;
  funcoes: string[];
  indisponivel: boolean;
  escaladoNoDia: boolean;
  escalasNoPeriodo: number;
  /** AAAA-MM-DD */
  ultimaEscala: string | null;
  recusasRecentes: number;
  naEquipeBase: boolean;
}

export interface AlternativaMusica {
  musicaId: number;
  titulo: string;
  artista: string;
  tom: string;
  motivos: string[];
}

export interface SugestaoMusica extends AlternativaMusica {
  momento: string;
  alternativas: AlternativaMusica[];
}

export interface AlternativaMembro {
  usuarioId: number;
  nome: string;
  motivos: string[];
}

export interface SugestaoMembro extends AlternativaMembro {
  funcao: string;
  alternativas: AlternativaMembro[];
}

export interface PenalizarSugestao {
  musicaIds: number[];
  usuarioIds: number[];
}

const plural = (n: number, um: string, varios: string) =>
  `${n} ${n === 1 ? um : varios}`;
const diasEntre = (de: string, ate: string) =>
  Math.round(
    (new Date(`${ate}T00:00:00Z`).getTime() -
      new Date(`${de}T00:00:00Z`).getTime()) /
      86_400_000,
  );
const formatarMedia = (media: number) => media.toFixed(1).replace('.', ',');

/** Quando a música foi usada pela última vez antes de `data` e se já está agendada depois. */
export function usoRelativo(
  datasDeUso: string[],
  data: string,
  inicioPeriodo: string,
) {
  let ultimaAntes: string | null = null;
  let proximaDepois: string | null = null;
  let vezesNoPeriodo = 0;
  for (const uso of datasDeUso) {
    if (uso < data) {
      if (!ultimaAntes || uso > ultimaAntes) ultimaAntes = uso;
      if (uso >= inicioPeriodo) vezesNoPeriodo++;
    } else if (uso > data && (!proximaDepois || uso < proximaDepois)) {
      proximaDepois = uso;
    }
  }
  return {
    semanasDesdeUltima: ultimaAntes
      ? Math.floor(diasEntre(ultimaAntes, data) / SEMANA_EM_DIAS)
      : null,
    semanasAteProxima: proximaDepois
      ? Math.floor(diasEntre(data, proximaDepois) / SEMANA_EM_DIAS)
      : null,
    vezesNoPeriodo,
  };
}

export function inicioDoPeriodo(data: string, meses: number): string {
  const d = new Date(`${data}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - meses);
  return isoDataCulto(d);
}

function pontuarMusica(
  estrategia: EstrategiaMusicas,
  semanas: number,
  vezes: number,
  fracaoConhece: number | null,
): number {
  const base = {
    rodizio: semanas,
    mais_tocadas: vezes * 3,
    equilibrio: semanas * 0.5 + vezes * 1.5,
  }[estrategia];
  return base + (fracaoConhece ?? 0.5) * 4;
}

function motivosDaMusica(
  candidata: MusicaCandidata,
  uso: ReturnType<typeof usoRelativo>,
  parametros: ParametrosGeracao,
): string[] {
  const motivos: string[] = [];
  if (uso.semanasDesdeUltima === null) {
    motivos.push('Ainda não tocada nesta igreja');
  } else if (uso.semanasDesdeUltima === 0) {
    motivos.push('Tocada na última semana');
  } else {
    motivos.push(
      `Não tocada há ${plural(uso.semanasDesdeUltima, 'semana', 'semanas')}`,
    );
  }
  if (candidata.fracaoConhece !== null) {
    motivos.push(
      `${Math.round(candidata.fracaoConhece * 100)}% da equipe marcou "conheço"`,
    );
  }
  if (parametros.estrategiaMusicas !== 'rodizio') {
    motivos.push(
      `${plural(uso.vezesNoPeriodo, 'vez', 'vezes')} em ${plural(parametros.periodoMeses, 'mês', 'meses')}`,
    );
  }
  return motivos;
}

/** Escolhe as músicas de cada momento pela estratégia, sem repetir e respeitando o intervalo mínimo. */
export function sugerirMusicas(
  candidatas: MusicaCandidata[],
  parametros: ParametrosGeracao,
  penalizar: number[] = [],
): { itens: SugestaoMusica[]; avisos: string[] } {
  const inicio = inicioDoPeriodo(parametros.data, parametros.periodoMeses);
  const avaliadas = candidatas.map((candidata) => {
    const uso = usoRelativo(candidata.datasDeUso, parametros.data, inicio);
    const menorDistancia = Math.min(
      uso.semanasDesdeUltima ?? Infinity,
      uso.semanasAteProxima ?? Infinity,
    );
    return {
      candidata,
      uso,
      nuncaTocada:
        uso.semanasDesdeUltima === null && uso.semanasAteProxima === null,
      recente: menorDistancia < parametros.evitarSemanas,
      nota:
        pontuarMusica(
          parametros.estrategiaMusicas,
          uso.semanasDesdeUltima ?? 0,
          uso.vezesNoPeriodo,
          candidata.fracaoConhece,
        ) -
        (penalizar.includes(candidata.musicaId)
          ? PENALIDADE_SUGESTAO_ANTERIOR
          : 0),
    };
  });

  const usadas = new Set<number>();
  const itens: SugestaoMusica[] = [];
  const avisos: string[] = [];
  const momentos = Object.keys(parametros.momentos)
    .filter((momento) => parametros.momentos[momento] > 0)
    .sort((a, b) => ordemDoMomento(a) - ordemDoMomento(b));

  for (const momento of momentos) {
    const tipos = TIPOS_DO_MOMENTO[momento] ?? TIPOS_PADRAO;
    // Música sem tipo cadastrado só entra como adoração (ou em momentos sem tipo próprio).
    const aceitaSemTipo =
      !(momento in TIPOS_DO_MOMENTO) || momento === 'Adorações';
    const compativeis = avaliadas
      .filter(
        ({ candidata }) =>
          !usadas.has(candidata.musicaId) &&
          (candidata.tipos.length === 0
            ? aceitaSemTipo
            : candidata.tipos.some((t) => tipos.includes(t))),
      )
      .sort(
        (a, b) =>
          b.nota - a.nota ||
          a.candidata.titulo.localeCompare(b.candidata.titulo, 'pt-BR'),
      );

    // Primeiro as que a equipe já conhece e não repetem; depois relaxa, avisando.
    const rigorosas = compativeis.filter((m) => !m.nuncaTocada && !m.recente);
    const relaxadas = [
      ...compativeis.filter((m) => m.nuncaTocada),
      ...compativeis.filter((m) => !m.nuncaTocada && m.recente),
    ];
    const quantidade = parametros.momentos[momento];
    const escolhidas = rigorosas.slice(0, quantidade);
    if (escolhidas.length < quantidade) {
      const extras = relaxadas.slice(0, quantidade - escolhidas.length);
      escolhidas.push(...extras);
      if (extras.length > 0) {
        avisos.push(
          `Poucas músicas elegíveis para ${momento}: incluí ${plural(extras.length, 'música', 'músicas')} ainda não tocada ou tocada recentemente.`,
        );
      }
      if (escolhidas.length < quantidade) {
        avisos.push(
          `Só encontrei ${plural(escolhidas.length, 'música', 'músicas')} para ${momento} (você pediu ${quantidade}).`,
        );
      }
    }

    // As alternativas seguem a mesma ordem de rigor: as que respeitam as regras vêm antes.
    const restantes = [...rigorosas, ...relaxadas].filter(
      (m) => !escolhidas.includes(m),
    );
    for (const escolhida of escolhidas) {
      usadas.add(escolhida.candidata.musicaId);
      itens.push({
        ...resumoMusica(
          escolhida.candidata,
          motivosDaMusica(escolhida.candidata, escolhida.uso, parametros),
        ),
        momento,
        alternativas: restantes
          .filter((m) => !usadas.has(m.candidata.musicaId))
          .slice(0, ALTERNATIVAS)
          .map((m) =>
            resumoMusica(
              m.candidata,
              motivosDaMusica(m.candidata, m.uso, parametros),
            ),
          ),
      });
    }
  }
  return { itens, avisos };
}

const ordemDoMomento = (momento: string) => {
  const indice = ORDEM_MOMENTOS.indexOf(momento);
  return indice === -1 ? ORDEM_MOMENTOS.length : indice;
};

const resumoMusica = (
  candidata: MusicaCandidata,
  motivos: string[],
): AlternativaMusica => ({
  musicaId: candidata.musicaId,
  titulo: candidata.titulo,
  artista: candidata.artista,
  tom: candidata.tom,
  motivos,
});

function pontuarMembro(
  estrategia: EstrategiaEquipe,
  membro: MembroCandidato,
  media: number,
  data: string,
): number {
  const semanas = membro.ultimaEscala
    ? Math.floor(diasEntre(membro.ultimaEscala, data) / SEMANA_EM_DIAS)
    : 52;
  const equilibrio = media - membro.escalasNoPeriodo;
  if (estrategia === 'rodizio')
    return semanas * 3 - membro.escalasNoPeriodo * 0.2;
  if (estrategia === 'manter_base')
    return (membro.naEquipeBase ? 100 : 0) + equilibrio;
  return equilibrio * 2 + semanas;
}

function motivosDoMembro(
  membro: MembroCandidato,
  media: number,
  parametros: ParametrosGeracao,
  unica: boolean,
  funcao: string,
): string[] {
  const motivos: string[] = [];
  if (unica)
    motivos.push(
      `Única opção disponível para ${funcao.toLowerCase()} nesta data`,
    );
  motivos.push(
    `${plural(membro.escalasNoPeriodo, 'escala', 'escalas')} em ${plural(parametros.periodoMeses, 'mês', 'meses')} (média ${formatarMedia(media)})`,
  );
  motivos.push(
    membro.ultimaEscala
      ? `Última vez há ${plural(Math.floor(diasEntre(membro.ultimaEscala, parametros.data) / SEMANA_EM_DIAS), 'semana', 'semanas')}`
      : 'Sem escalas no período',
  );
  if (membro.recusasRecentes > 0) {
    motivos.push(
      `Recusou ${plural(membro.recusasRecentes, 'escala', 'escalas')} recentemente`,
    );
  }
  if (membro.naEquipeBase && parametros.estrategiaEquipe === 'manter_base') {
    motivos.push('Estava na última escala deste culto');
  }
  return motivos;
}

/**
 * Preenche cada vaga com a melhor pessoa disponível. As funções com menos candidatos são
 * preenchidas primeiro, para quem toca mais de um instrumento não "faltar" onde é raro.
 */
export function sugerirEquipe(
  membros: MembroCandidato[],
  parametros: ParametrosGeracao,
  penalizar: number[] = [],
): { itens: SugestaoMembro[]; avisos: string[] } {
  const ativos = membros.filter((m) => m.funcoes.length > 0);
  const media = ativos.length
    ? ativos.reduce((soma, m) => soma + m.escalasNoPeriodo, 0) / ativos.length
    : 0;
  const nota = (membro: MembroCandidato) =>
    pontuarMembro(parametros.estrategiaEquipe, membro, media, parametros.data) -
    (penalizar.includes(membro.usuarioId) ? PENALIDADE_SUGESTAO_ANTERIOR : 0) -
    membro.recusasRecentes * PENALIDADE_RECUSA;
  const elegiveis = (funcao: string) =>
    ativos.filter(
      (m) => m.funcoes.includes(funcao) && !m.indisponivel && !m.escaladoNoDia,
    );

  const funcoes = Object.keys(parametros.vagas)
    .filter((funcao) => parametros.vagas[funcao] > 0)
    .sort((a, b) => elegiveis(a).length - elegiveis(b).length);

  const escalados = new Set<number>();
  const porFuncao = new Map<string, SugestaoMembro[]>();
  const avisos: string[] = [];

  for (const funcao of funcoes) {
    const candidatos = elegiveis(funcao)
      .filter((m) => !escalados.has(m.usuarioId))
      .sort(
        (a, b) => nota(b) - nota(a) || a.nome.localeCompare(b.nome, 'pt-BR'),
      );
    const vagas = parametros.vagas[funcao];
    const unica = candidatos.length <= vagas;
    const escolhidos = candidatos.slice(0, vagas);
    escolhidos.forEach((m) => escalados.add(m.usuarioId));
    const restantes = candidatos.slice(vagas);
    porFuncao.set(
      funcao,
      escolhidos.map((m) => ({
        usuarioId: m.usuarioId,
        nome: m.nome,
        funcao,
        motivos: motivosDoMembro(m, media, parametros, unica, funcao),
        alternativas: restantes.slice(0, ALTERNATIVAS).map((alt) => ({
          usuarioId: alt.usuarioId,
          nome: alt.nome,
          motivos: motivosDoMembro(alt, media, parametros, false, funcao),
        })),
      })),
    );
    if (escolhidos.length < vagas) {
      avisos.push(
        escolhidos.length === 0
          ? `Ninguém disponível para ${funcao} nesta data.`
          : `Só ${plural(escolhidos.length, 'pessoa disponível', 'pessoas disponíveis')} para ${funcao} (você pediu ${vagas}).`,
      );
    }
  }

  // Mantém a ordem pedida nas vagas (Vocal, Violão…), não a de preenchimento.
  const itens = Object.keys(parametros.vagas).flatMap(
    (funcao) => porFuncao.get(funcao) ?? [],
  );
  return { itens, avisos };
}
