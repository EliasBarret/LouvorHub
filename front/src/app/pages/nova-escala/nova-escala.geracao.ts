import {
  AlternativaMembroSugerido,
  AlternativaMusicaSugerida,
  ConfigGeracao,
  ParametrosGeracaoInfo,
  PedidoSugestao,
  SugestaoEscala,
} from '../../models';
import { equipeUniao } from './nova-escala.dominio';
import { MusicaDoRascunho, RascunhoEscala } from './nova-escala.models';

/** Valores iniciais da tela de parâmetros: o padrão salvo do culto ou a composição da última escala. */
export function configInicial(info: ParametrosGeracaoInfo): ConfigGeracao {
  return (
    info.preferencia ?? {
      estrategiaEquipe: 'equilibrada',
      estrategiaMusicas: 'rodizio',
      vagas: { ...info.vagasPadrao },
      momentos: { ...info.momentosPadrao },
      evitarSemanas: 3,
      periodoMeses: 3,
    }
  );
}

export interface BaseDaSugestao {
  igrejaId: number;
  tipoCultoId: number | null;
  tipoCultoNome: string;
  horario: string;
  horarioFim: string;
  pedirConfirmacao: boolean;
}

/** Transforma a sugestão da API num rascunho do assistente, para ser revisado e editado. */
export function rascunhoDeSugestao(sugestao: SugestaoEscala, base: BaseDaSugestao): RascunhoEscala {
  const musicas: MusicaDoRascunho[] = sugestao.musicas.map((m) => ({
    musicaId: m.musicaId,
    titulo: m.titulo,
    artista: m.artista,
    momento: m.momento,
    tom: m.tom,
    tomPadrao: m.tom,
  }));
  return {
    repertorioId: null,
    igrejaId: base.igrejaId,
    tipoCultoId: base.tipoCultoId,
    tipoCultoNome: base.tipoCultoNome,
    dataCulto: sugestao.parametros.data,
    horario: base.horario,
    horarioFim: base.horarioFim,
    nome: '',
    localCulto: '',
    aviso: '',
    paleta: [],
    pedirConfirmacao: base.pedirConfirmacao,
    musicas,
    modo: 'mesma',
    equipe: sugestao.equipe.map((m) => ({ usuarioId: m.usuarioId, funcao: m.funcao })),
    equipePorMusica: {},
    origem: 'automatica',
    copiadaDe: '',
    motivos: {
      musicas: Object.fromEntries(sugestao.musicas.map((m) => [m.musicaId, m.motivos])),
      equipe: Object.fromEntries(sugestao.equipe.map((m) => [m.usuarioId, m.motivos])),
    },
    sugestao,
  };
}

/**
 * Aplica a sugestão ao rascunho em andamento: troca músicas e equipe, mas preserva o que o ministro
 * já preencheu (nome, local, aviso, paleta, pedido de presença) e os horários se o culto for o mesmo.
 */
export function aplicarSugestao(atual: RascunhoEscala, sugestao: SugestaoEscala, base: BaseDaSugestao): RascunhoEscala {
  const gerado = rascunhoDeSugestao(sugestao, base);
  const mesmoCulto = atual.tipoCultoId === base.tipoCultoId && !!atual.horario;
  return {
    ...atual,
    igrejaId: base.igrejaId,
    tipoCultoId: base.tipoCultoId,
    tipoCultoNome: base.tipoCultoNome,
    dataCulto: gerado.dataCulto,
    horario: mesmoCulto ? atual.horario : base.horario,
    horarioFim: mesmoCulto ? atual.horarioFim : base.horarioFim,
    musicas: gerado.musicas,
    modo: 'mesma',
    equipe: gerado.equipe,
    equipePorMusica: {},
    origem: 'automatica',
    copiadaDe: '',
    motivos: gerado.motivos,
    sugestao,
  };
}

/** Parâmetros usados na sugestão (a API devolve junto com a data). */
export function configDaSugestao(sugestao: SugestaoEscala): ConfigGeracao {
  const { data: _data, ...config } = sugestao.parametros;
  return config;
}

export interface ResumoDaSugestao {
  /** Músicas agrupadas por momento, na ordem do culto. */
  musicas: { momento: string; titulos: string[] }[];
  /** Pessoas agrupadas por função, na ordem em que a sugestão as trouxe. */
  equipe: { funcao: string; nomes: string[] }[];
}

/** Versão compacta da sugestão para listas (ex.: "Gerar o mês"). */
export function resumoDaSugestao(sugestao: SugestaoEscala): ResumoDaSugestao {
  const musicas: ResumoDaSugestao['musicas'] = [];
  for (const musica of sugestao.musicas) {
    const ultimo = musicas[musicas.length - 1];
    if (ultimo?.momento === musica.momento) ultimo.titulos.push(musica.titulo);
    else musicas.push({ momento: musica.momento, titulos: [musica.titulo] });
  }
  const equipe: ResumoDaSugestao['equipe'] = [];
  for (const membro of sugestao.equipe) {
    const grupo = equipe.find((g) => g.funcao === membro.funcao);
    if (grupo) grupo.nomes.push(membro.nome);
    else equipe.push({ funcao: membro.funcao, nomes: [membro.nome] });
  }
  return { musicas, equipe };
}

/**
 * Músicas que podem entrar no lugar de `musicaId`: a sugerida originalmente (para desfazer) e as
 * alternativas do mesmo momento, sem as que já estão na escala.
 */
export function opcoesParaMusica(r: RascunhoEscala, musicaId: number): AlternativaMusicaSugerida[] {
  const atual = r.musicas.find((m) => m.musicaId === musicaId);
  if (!r.sugestao || !atual) return [];
  const doMomento = r.sugestao.musicas.filter((m) => m.momento === atual.momento);
  const vaga =
    doMomento.find((m) => m.musicaId === musicaId) ??
    doMomento.find((m) => m.alternativas.some((a) => a.musicaId === musicaId));
  if (!vaga) return [];
  const { alternativas, momento: _momento, ...original } = vaga;
  const naEscala = new Set(r.musicas.map((m) => m.musicaId));
  return [original, ...alternativas].filter((m) => !naEscala.has(m.musicaId));
}

/** Pessoas que podem entrar no lugar de `usuarioId`, na mesma função: a sugerida e as alternativas. */
export function opcoesParaMembro(r: RascunhoEscala, usuarioId: number): AlternativaMembroSugerido[] {
  const atual = equipeUniao(r).find((m) => m.usuarioId === usuarioId);
  if (!r.sugestao || !atual) return [];
  const daFuncao = r.sugestao.equipe.filter((m) => m.funcao === atual.funcao);
  const vaga =
    daFuncao.find((m) => m.usuarioId === usuarioId) ??
    daFuncao.find((m) => m.alternativas.some((a) => a.usuarioId === usuarioId));
  if (!vaga) return [];
  const { alternativas, funcao: _funcao, ...original } = vaga;
  const naEscala = new Set(equipeUniao(r).map((m) => m.usuarioId));
  return [original, ...alternativas].filter((m) => !naEscala.has(m.usuarioId));
}

/** Troca uma música sugerida por uma das alternativas, mantendo momento e posição. */
export function trocarMusicaSugerida(
  r: RascunhoEscala,
  musicaId: number,
  alternativa: AlternativaMusicaSugerida,
): RascunhoEscala {
  if (r.musicas.some((m) => m.musicaId === alternativa.musicaId)) return r;
  const { [musicaId]: _antigos, ...motivosRestantes } = r.motivos.musicas;
  return {
    ...r,
    musicas: r.musicas.map((m) =>
      m.musicaId === musicaId
        ? {
            ...m,
            musicaId: alternativa.musicaId,
            titulo: alternativa.titulo,
            artista: alternativa.artista,
            tom: alternativa.tom,
            tomPadrao: alternativa.tom,
            versaoId: null,
            versoes: undefined,
            sequenciaTons: undefined,
          }
        : m,
    ),
    motivos: { ...r.motivos, musicas: { ...motivosRestantes, [alternativa.musicaId]: alternativa.motivos } },
  };
}

/** Troca uma pessoa sugerida por uma alternativa, na mesma função. */
export function trocarMembroSugerido(
  r: RascunhoEscala,
  usuarioId: number,
  alternativa: AlternativaMembroSugerido,
): RascunhoEscala {
  if (equipeUniao(r).some((m) => m.usuarioId === alternativa.usuarioId)) return r;
  const { [usuarioId]: _antigos, ...motivosRestantes } = r.motivos.equipe;
  const trocar = (lista: RascunhoEscala['equipe']) =>
    lista.map((m) => (m.usuarioId === usuarioId ? { ...m, usuarioId: alternativa.usuarioId } : m));
  return {
    ...r,
    equipe: trocar(r.equipe),
    equipePorMusica: Object.fromEntries(Object.entries(r.equipePorMusica).map(([id, lista]) => [id, trocar(lista)])),
    motivos: { ...r.motivos, equipe: { ...motivosRestantes, [alternativa.usuarioId]: alternativa.motivos } },
  };
}

/** O que enviar em "Gerar outra sugestão" para a API evitar repetir as escolhas atuais. */
export function penalizarEscolhas(r: RascunhoEscala): NonNullable<PedidoSugestao['penalizar']> {
  return {
    musicaIds: r.musicas.map((m) => m.musicaId),
    usuarioIds: equipeUniao(r).map((m) => m.usuarioId),
  };
}
