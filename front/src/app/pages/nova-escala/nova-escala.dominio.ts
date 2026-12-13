import {
  Musica,
  PaletaCoresItem,
  Repertorio,
  RepertorioForm,
  TipoCulto,
  TipoMusica,
  DisponibilidadeMembro,
  UsoMusica,
} from '../../models';
import { VOCAL, compararFuncoes, funcaoDoInstrumento } from '../../utils/funcoes';
import {
  AlertaRevisao,
  CORES_PALETA,
  EscalaExistente,
  MembroEquipe,
  MembroEscalado,
  MOMENTO_DO_TIPO,
  MOMENTO_PADRAO,
  MusicaDoRascunho,
  RascunhoEscala,
  VersaoDoRascunho,
} from './nova-escala.models';

// ─── Datas (AAAA-MM-DD, sempre no calendário local) ───────────────────────────

export const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const DIAS_LONGOS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const p2 = (n: number) => String(n).padStart(2, '0');

export function isoDeData(data: Date): string {
  return `${data.getFullYear()}-${p2(data.getMonth() + 1)}-${p2(data.getDate())}`;
}

export function dataDeIso(iso: string): Date {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return new Date(ano, mes - 1, dia);
}

export function hojeIso(agora: Date = new Date()): string {
  return isoDeData(agora);
}

/** 'DD/MM/AAAA' (formato das escalas vindas da API) para AAAA-MM-DD. Datas ISO passam direto. */
export function brParaIso(data: string): string {
  if (!data.includes('/')) return data.substring(0, 10);
  const [dia, mes, ano] = data.split('/');
  return `${ano}-${mes}-${dia}`;
}

export function diaDaSemana(iso: string): number {
  return dataDeIso(iso).getDay();
}

/** Quantos dias de `de` até `ate` (negativo quando `ate` vem antes). */
export function diasEntre(de: string, ate: string): number {
  return Math.round((dataDeIso(ate).getTime() - dataDeIso(de).getTime()) / 86_400_000);
}

/** '06/12' */
export function rotuloDiaMes(iso: string): string {
  const [, mes, dia] = iso.split('-');
  return `${dia}/${mes}`;
}

/** 'Dom 06/12' */
export function rotuloDataCurta(iso: string): string {
  return `${DIAS_CURTOS[diaDaSemana(iso)]} ${rotuloDiaMes(iso)}`;
}

/** 'Domingo, 06 dez 2026' */
export function rotuloDataLonga(iso: string): string {
  const d = dataDeIso(iso);
  return `${DIAS_LONGOS[d.getDay()]}, ${p2(d.getDate())} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}

/** As próximas ocorrências (a partir de `aPartirDe`, inclusive) nos dias da semana informados. */
export function proximasDatas(diasSemana: number[], aPartirDe: string, quantidade = 3): string[] {
  if (diasSemana.length === 0) return [];
  const datas: string[] = [];
  const base = dataDeIso(aPartirDe);
  for (let i = 0; i < 120 && datas.length < quantidade; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    if (diasSemana.includes(d.getDay())) datas.push(isoDeData(d));
  }
  return datas;
}

/** Todas as ocorrências de um mês (AAAA-MM) nos dias da semana informados. */
export function datasDoMes(diasSemana: number[], mes: string): string[] {
  const [ano, m] = mes.split('-').map(Number);
  const datas: string[] = [];
  for (let dia = 1; dia <= 31; dia++) {
    const d = new Date(ano, m - 1, dia);
    if (d.getMonth() !== m - 1) break;
    if (diasSemana.includes(d.getDay())) datas.push(isoDeData(d));
  }
  return datas;
}

export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

// ─── Rascunho ─────────────────────────────────────────────────────────────────

export function rascunhoVazio(): RascunhoEscala {
  return {
    repertorioId: null,
    igrejaId: null,
    tipoCultoId: null,
    tipoCultoNome: '',
    dataCulto: '',
    horario: '',
    horarioFim: '',
    nome: '',
    localCulto: '',
    aviso: '',
    paleta: [],
    pedirConfirmacao: true,
    musicas: [],
    modo: 'mesma',
    equipe: [],
    equipePorMusica: {},
    origem: 'zero',
    copiadaDe: '',
    motivos: { musicas: {}, equipe: {} },
  };
}

export const detalhesCompletos = (r: RascunhoEscala): boolean =>
  !!(r.igrejaId && r.tipoCultoNome.trim() && r.dataCulto);

// ─── Músicas e blocos ─────────────────────────────────────────────────────────

/** Momento sugerido pelos tipos da música; sem tipo, herda o da música anterior. */
export function momentoSugerido(tipos: TipoMusica[] | undefined, existentes: MusicaDoRascunho[]): string {
  const tipo = (tipos ?? []).find((t) => MOMENTO_DO_TIPO[t]);
  if (tipo) return MOMENTO_DO_TIPO[tipo];
  return existentes.length ? existentes[existentes.length - 1].momento : MOMENTO_PADRAO;
}

/** Só guarda as versões quando há escolha a fazer (2 ou mais). */
export function versoesDoRascunho(
  versoes: { id: number; nome: string; principal: boolean; tom: string }[] | undefined,
): VersaoDoRascunho[] | undefined {
  if (!versoes || versoes.length < 2) return undefined;
  return versoes.map(({ id, nome, principal, tom }) => ({ id, nome, principal, tom }));
}

export function novaMusicaDoRascunho(musica: Musica, existentes: MusicaDoRascunho[]): MusicaDoRascunho {
  return {
    musicaId: musica.id,
    titulo: musica.titulo,
    artista: musica.artista,
    momento: momentoSugerido(musica.tipos, existentes),
    tom: musica.tom,
    tomPadrao: musica.tom,
    versaoId: null,
    versoes: versoesDoRascunho(musica.versoes),
    sequenciaTons: musica.formato === 'medley' ? musica.sequenciaTons : undefined,
  };
}

/**
 * Troca a versão usada no culto. O tom acompanha a versão, a não ser que já tenha sido mudado à mão.
 * Escolher a principal grava `null` (segue a principal mesmo se ela mudar depois).
 */
export function comVersao(musica: MusicaDoRascunho, versaoId: number): MusicaDoRascunho {
  const versao = musica.versoes?.find((v) => v.id === versaoId);
  if (!versao) return musica;
  const tomPadrao = versao.tom || musica.tomPadrao;
  const tomMudado = !!musica.tom && musica.tom !== musica.tomPadrao;
  return {
    ...musica,
    versaoId: versao.principal ? null : versao.id,
    tomPadrao,
    tom: tomMudado ? musica.tom : tomPadrao,
  };
}

/** Versão em uso: a escolhida ou, sem escolha, a principal. */
export function versaoEmUso(musica: MusicaDoRascunho): VersaoDoRascunho | undefined {
  const versoes = musica.versoes ?? [];
  return versoes.find((v) => v.id === musica.versaoId) ?? versoes.find((v) => v.principal);
}

export interface BlocoDoRascunho {
  nome: string;
  descricao?: string;
  musicas: MusicaDoRascunho[];
}

/** Músicas seguidas com o mesmo momento (e a mesma descrição) formam um bloco. */
export function agruparEmBlocos(musicas: MusicaDoRascunho[]): BlocoDoRascunho[] {
  const blocos: BlocoDoRascunho[] = [];
  for (const musica of musicas) {
    const ultimo = blocos[blocos.length - 1];
    if (ultimo && ultimo.nome === musica.momento && ultimo.descricao === musica.blocoDescricao) {
      ultimo.musicas.push(musica);
    } else {
      blocos.push({ nome: musica.momento, descricao: musica.blocoDescricao, musicas: [musica] });
    }
  }
  return blocos;
}

// ─── Equipe ───────────────────────────────────────────────────────────────────

export const chaveEquipe = (lista: MembroEscalado[]): string =>
  lista.map((m) => `${m.usuarioId}:${m.funcao}`).sort().join('|');

export const mesmaEquipe = (a: MembroEscalado[], b: MembroEscalado[]): boolean =>
  chaveEquipe(a) === chaveEquipe(b);

export function ordenarEquipe(lista: MembroEscalado[]): MembroEscalado[] {
  return lista
    .map((membro, indice) => ({ membro, indice }))
    .sort((a, b) => compararFuncoes(a.membro.funcao, b.membro.funcao) || a.indice - b.indice)
    .map(({ membro }) => membro);
}

export function equipeDaMusica(r: RascunhoEscala, musicaId: number): MembroEscalado[] {
  return r.modo === 'mesma' ? r.equipe : r.equipePorMusica[musicaId] ?? [];
}

/** Quem conduz a música, desde que ainda esteja escalado nela. */
export function conducaoDaMusica(r: RascunhoEscala, musica: MusicaDoRascunho): number | null {
  const id = musica.conducaoId;
  if (id == null) return null;
  return equipeDaMusica(r, musica.musicaId).some((m) => m.usuarioId === id) ? id : null;
}

/** Cada pessoa uma vez só, com a função da primeira música em que aparece. */
export function equipeUniao(r: RascunhoEscala): MembroEscalado[] {
  if (r.modo === 'mesma') return r.equipe;
  const vistos = new Map<number, MembroEscalado>();
  for (const musica of r.musicas) {
    for (const membro of r.equipePorMusica[musica.musicaId] ?? []) {
      if (!vistos.has(membro.usuarioId)) vistos.set(membro.usuarioId, membro);
    }
  }
  return [...vistos.values()];
}

/**
 * Tocar na pessoa na mesma função a remove; numa função diferente, troca a função
 * (cada pessoa toca uma coisa só em cada música).
 */
export function alternarMembro(lista: MembroEscalado[], usuarioId: number, funcao: string): MembroEscalado[] {
  const indice = lista.findIndex((m) => m.usuarioId === usuarioId);
  if (indice >= 0 && lista[indice].funcao === funcao) return lista.filter((_, i) => i !== indice);
  if (indice >= 0) return lista.map((m, i) => (i === indice ? { usuarioId, funcao } : m));
  return [...lista, { usuarioId, funcao }];
}

/** No modo "por música": quantas músicas têm equipe diferente da mais comum. */
export function musicasComEquipeDiferente(r: RascunhoEscala): number {
  if (r.modo === 'mesma' || r.musicas.length === 0) return 0;
  const frequencia = new Map<string, number>();
  for (const musica of r.musicas) {
    const chave = chaveEquipe(r.equipePorMusica[musica.musicaId] ?? []);
    frequencia.set(chave, (frequencia.get(chave) ?? 0) + 1);
  }
  return r.musicas.length - Math.max(...frequencia.values());
}

export function membroEquipeDe(
  membro: { usuarioId: number; usuario?: { nome?: string; avatar?: string | null } },
  funcoes: string[],
): MembroEquipe {
  const nome = membro.usuario?.nome ?? `Usuário #${membro.usuarioId}`;
  const partes = nome.split(' ').filter(Boolean);
  return {
    usuarioId: membro.usuarioId,
    nome,
    primeiroNome: partes[0] ?? nome,
    iniciais: partes.slice(0, 2).map((p) => p[0]).join('').toUpperCase(),
    avatar: membro.usuario?.avatar ?? null,
    funcoes,
  };
}

// ─── Paleta ───────────────────────────────────────────────────────────────────

export const LIMITE_NOME_COR = 30;

/** Nome da cor: o que a pessoa deu à cor, o da lista pronta ou, por último, o código. */
export const nomeDaCor = (hex: string, nomes?: Record<string, string> | null): string => {
  const codigo = hex.toUpperCase();
  const proprio = nomes?.[codigo]?.trim() || nomes?.[hex]?.trim();
  return proprio || (CORES_PALETA.find((cor) => cor.hex === codigo)?.nome ?? codigo);
};

/** Tira vestimentas vazias e normaliza as cores (#RRGGBB em maiúsculas, sem repetir). */
export function normalizarPaleta(paleta: PaletaCoresItem[]): PaletaCoresItem[] {
  return paleta
    .map((item) => {
      const cores = [...new Set(item.cores.map((cor) => cor.toUpperCase()))];
      const nomes = normalizarNomes(cores, item.nomes);
      return {
        descricao: item.descricao.trim(),
        cores,
        ...(nomes && { nomes }),
      };
    })
    .filter((item) => item.descricao || item.cores.length > 0);
}

/** Só guarda nomes não vazios de cores que continuam na vestimenta. */
function normalizarNomes(cores: string[], nomes?: Record<string, string> | null): Record<string, string> | null {
  if (!nomes) return null;
  const resultado: Record<string, string> = {};
  for (const [hex, nome] of Object.entries(nomes)) {
    const codigo = hex.toUpperCase();
    const limpo = (nome ?? '').trim().slice(0, LIMITE_NOME_COR);
    if (limpo && cores.includes(codigo)) resultado[codigo] = limpo;
  }
  return Object.keys(resultado).length ? resultado : null;
}

/** 'Camisa: azul, rosa · Calça: marrom' */
export function resumoPaleta(paleta: PaletaCoresItem[]): string {
  return paleta
    .map((item) => `${item.descricao || 'Sem nome'}: ${item.cores.length ? item.cores.map((cor) => nomeDaCor(cor, item.nomes)).join(', ') : 'sem cor'}`)
    .join(' · ');
}

// ─── Conversões ───────────────────────────────────────────────────────────────

/** Monta o corpo do POST/PUT de repertórios (mesmo contrato do formulário clássico). */
export function paraRepertorioForm(r: RascunhoEscala): RepertorioForm {
  return {
    nome: r.nome.trim() || r.tipoCultoNome,
    dataCulto: r.dataCulto,
    horario: r.horario,
    horarioFim: r.horarioFim,
    tipoCulto: r.tipoCultoNome,
    localCulto: r.localCulto.trim(),
    aviso: r.aviso.trim(),
    paletaCores: normalizarPaleta(r.paleta),
    pedirConfirmacao: r.pedirConfirmacao,
    status: 'aguardando_aprovacao',
    igrejaId: r.igrejaId ?? undefined,
    blocos: agruparEmBlocos(r.musicas).map((bloco) => ({
      nome: bloco.nome,
      descricao: bloco.descricao || undefined,
      musicas: bloco.musicas.map((musica) => {
        const equipe = equipeDaMusica(r, musica.musicaId);
        return {
          musicaId: musica.musicaId,
          ...(musica.versaoId ? { versaoId: musica.versaoId } : {}),
          tomOverride: musica.tom && musica.tom !== musica.tomPadrao ? musica.tom : undefined,
          cantores: equipe.filter((m) => m.funcao === VOCAL).map((m) => m.usuarioId),
          musicos: equipe
            .filter((m) => m.funcao !== VOCAL)
            .map((m) => ({ usuarioId: m.usuarioId, instrumento: m.funcao })),
          // O assistente é a fonte da verdade: sempre envia (null tira a condução).
          conducaoId: conducaoDaMusica(r, musica),
        };
      }),
    })),
  };
}

/** Abre uma escala existente no assistente. O modo "mesma equipe" é deduzido. */
export function rascunhoDeRepertorio(rep: Repertorio, tipos: TipoCulto[]): RascunhoEscala {
  const base = rascunhoVazio();
  const tipo = tipos.find((t) => t.nome === rep.tipoCulto && (!t.igrejaId || t.igrejaId === rep.igrejaId));

  const musicas: MusicaDoRascunho[] = [];
  const equipePorMusica: Record<number, MembroEscalado[]> = {};
  const registrar = (mr: NonNullable<Repertorio['musicas']>[number], momento: string, descricao?: string) => {
    // O padrão é o tom da versão escolhida (ou da música); o tom do culto só difere se foi mudado.
    const tomPadrao = mr.versao?.tom || mr.tom;
    musicas.push({
      musicaId: mr.id,
      titulo: mr.titulo,
      artista: mr.artista,
      momento,
      tom: mr.tomOverride ?? tomPadrao,
      tomPadrao,
      versaoId: mr.versaoId ?? null,
      versoes: versoesDoRascunho(mr.versoes),
      sequenciaTons: mr.formato === 'medley' ? mr.partes?.map((p) => p.tom || '?') : undefined,
      blocoDescricao: descricao || undefined,
      conducaoId: mr.conducao?.id ?? null,
    });
    equipePorMusica[mr.id] = [
      ...mr.cantores.map((c) => ({ usuarioId: c.id, funcao: VOCAL })),
      ...mr.musicos.map((m) => ({ usuarioId: m.id, funcao: funcaoDoInstrumento(m.instrumento) })),
    ];
  };

  if (rep.blocos?.length) {
    for (const bloco of rep.blocos) {
      for (const musica of bloco.musicas) registrar(musica, bloco.nome, bloco.descricao ?? undefined);
    }
  } else {
    for (const musica of rep.musicas ?? []) registrar(musica, 'Músicas');
  }

  const equipes = musicas.map((m) => equipePorMusica[m.musicaId]);
  const todasIguais = equipes.every((equipe) => mesmaEquipe(equipe, equipes[0]));

  return {
    ...base,
    repertorioId: rep.id,
    igrejaId: rep.igrejaId ?? null,
    tipoCultoId: tipo?.id ?? null,
    tipoCultoNome: rep.tipoCulto,
    dataCulto: brParaIso(rep.dataCulto),
    horario: rep.horario ?? '',
    horarioFim: rep.horarioFim ?? '',
    nome: rep.nome === rep.tipoCulto ? '' : rep.nome,
    localCulto: rep.localCulto ?? '',
    aviso: rep.aviso ?? '',
    paleta: (rep.paletaCores ?? []).map((p) => ({
      descricao: p.descricao,
      cores: [...p.cores],
      ...(p.nomes && { nomes: { ...p.nomes } }),
    })),
    pedirConfirmacao: rep.pedirConfirmacao ?? false,
    musicas,
    modo: todasIguais ? 'mesma' : 'por_musica',
    equipe: todasIguais ? [...(equipes[0] ?? [])] : [],
    equipePorMusica: todasIguais ? {} : equipePorMusica,
  };
}

export interface OpcoesCopia {
  /** Culto, horários, local e observações. */
  detalhes: boolean;
  paleta: boolean;
  equipe: boolean;
  musicas: boolean;
}

/** Começa uma escala nova a partir de outra, copiando só o que a pessoa marcou. */
export function rascunhoCopiadoDe(
  origem: Repertorio,
  opcoes: OpcoesCopia,
  tipos: TipoCulto[],
  hoje: string,
): RascunhoEscala {
  const completo = rascunhoDeRepertorio(origem, tipos);
  const rascunho: RascunhoEscala = {
    ...rascunhoVazio(),
    igrejaId: completo.igrejaId,
    origem: 'copia',
    copiadaDe: `${origem.nome} · ${rotuloDataCurta(completo.dataCulto)}`,
    pedirConfirmacao: true,
  };

  if (opcoes.detalhes) {
    const tipo = tipos.find((t) => t.id === completo.tipoCultoId);
    Object.assign(rascunho, {
      tipoCultoId: completo.tipoCultoId,
      tipoCultoNome: completo.tipoCultoNome,
      horario: completo.horario,
      horarioFim: completo.horarioFim,
      nome: completo.nome,
      localCulto: completo.localCulto,
      aviso: completo.aviso,
      dataCulto: proximasDatas(tipo?.diasSemana ?? [], hoje, 1)[0] ?? '',
    });
  }
  if (opcoes.paleta) rascunho.paleta = completo.paleta;
  if (opcoes.musicas) rascunho.musicas = completo.musicas;
  if (opcoes.equipe) {
    rascunho.modo = completo.modo;
    rascunho.equipe = completo.equipe;
    if (completo.modo === 'por_musica' && opcoes.musicas) rascunho.equipePorMusica = completo.equipePorMusica;
    // Sem as músicas, só dá para aproveitar uma equipe única.
    if (completo.modo === 'por_musica' && !opcoes.musicas) {
      rascunho.modo = 'mesma';
      rascunho.equipe = equipeUniao(completo);
    }
  }
  return rascunho;
}

// ─── Revisão: checklist automático ────────────────────────────────────────────

export interface ContextoAlertas {
  hoje: string;
  membros: Map<number, MembroEquipe>;
  /** Situação de cada membro na data da escala. */
  disponibilidade: Map<number, DisponibilidadeMembro>;
  uso: Map<number, UsoMusica>;
  escalasExistentes: EscalaExistente[];
}

const LIMITE_REPETICAO_DIAS = 14;

export function descreverIntervalo(dias: number): string {
  if (dias < 7) return plural(dias, 'dia', 'dias');
  return plural(Math.floor(dias / 7), 'semana', 'semanas');
}

export function calcularAlertas(r: RascunhoEscala, ctx: ContextoAlertas): AlertaRevisao[] {
  const alertas: AlertaRevisao[] = [];

  if (r.dataCulto && r.dataCulto < ctx.hoje) {
    alertas.push({ nivel: 'aviso', texto: 'A data escolhida já passou.', etapa: 0 });
  }
  const duplicada = ctx.escalasExistentes.find(
    (e) => e.tipoCulto === r.tipoCultoNome && e.dataCulto === r.dataCulto && e.id !== r.repertorioId,
  );
  if (duplicada) {
    alertas.push({ nivel: 'aviso', texto: 'Já existe uma escala deste culto nesta data.', etapa: 0 });
  }

  if (r.musicas.length === 0) {
    alertas.push({ nivel: 'bloqueio', texto: 'Nenhuma música adicionada.', etapa: 1 });
  }
  for (const musica of r.musicas) {
    const uso = ctx.uso.get(musica.musicaId);
    if (!uso || !r.dataCulto) continue;
    if (uso.ultimaVez) {
      const dias = diasEntre(uso.ultimaVez, r.dataCulto);
      if (dias >= 0 && dias < LIMITE_REPETICAO_DIAS) {
        alertas.push({
          nivel: 'aviso',
          texto: `“${musica.titulo}” foi tocada há ${descreverIntervalo(dias)}.`,
          etapa: 1,
        });
        continue;
      }
    }
    if (uso.proximaVez) {
      const dias = Math.abs(diasEntre(uso.proximaVez, r.dataCulto));
      if (dias > 0 && dias < LIMITE_REPETICAO_DIAS) {
        alertas.push({
          nivel: 'aviso',
          texto: `“${musica.titulo}” já está na escala de ${rotuloDiaMes(uso.proximaVez)}.`,
          etapa: 1,
        });
      }
    }
  }

  const uniao = equipeUniao(r);
  if (uniao.length === 0) {
    alertas.push({ nivel: 'aviso', texto: 'Ninguém escalado ainda.', etapa: 2 });
  }
  for (const escalado of uniao) {
    const nome = ctx.membros.get(escalado.usuarioId)?.nome ?? `Usuário #${escalado.usuarioId}`;
    const situacao = ctx.disponibilidade.get(escalado.usuarioId);
    if (situacao?.status === 'indisponivel') {
      const motivo = situacao.motivo ? ` · ${situacao.motivo}` : '';
      alertas.push({
        nivel: 'grave',
        texto: `${nome} está indisponível nesta data (${situacao.detalhe ?? 'período informado'}${motivo}).`,
        etapa: 2,
      });
    } else if (situacao?.status === 'escalado_no_dia') {
      alertas.push({
        nivel: 'aviso',
        texto: `${nome} já está escalado(a) em outro culto no mesmo dia (${situacao.detalhe ?? ''}).`,
        etapa: 2,
      });
    }
  }
  if (r.modo === 'por_musica') {
    for (const musica of r.musicas) {
      if (equipeDaMusica(r, musica.musicaId).length === 0) {
        alertas.push({ nivel: 'grave', texto: `“${musica.titulo}” está sem equipe.`, etapa: 2 });
      }
    }
  }
  return alertas;
}
