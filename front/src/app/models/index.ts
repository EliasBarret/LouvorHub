export type Perfil = 'ADM' | 'Pastor' | 'Ministro' | 'Sonoplasta' | 'Musico' | 'Cantor';

// ─── Auth ─────────────────────────────────────────────────────────────────────

export interface LoginForm {
  email: string;
  senha: string;
}

export interface RegisterForm {
  nome: string;
  email: string;
  senha: string;
  funcao?: string;
  ministerio?: string;
  avatar?: string | null;
}

export interface ChangePasswordForm {
  senhaAtual: string;
  novaSenha: string;
}

export interface AuthData {
  token: string;
  usuario: Usuario;
}

export interface Igreja {
  id: number;
  nome: string;
  cidade?: string;
  observacoes?: string;
}

export interface TipoCulto {
  id: number;
  nome: string;
  horario: string;
  horarioFim?: string;
  /** Dias em que o culto acontece (0 = domingo … 6 = sábado). Sugere a data na nova escala. */
  diasSemana?: number[];
  igrejaId?: number;
  igreja?: { id: number; nome: string };
  criadoEm?: string;
}

export interface MembroIgreja {
  id: number;
  usuarioId: number;
  igrejaId: number;
  perfil: Perfil;
  usuario?: Usuario;
  igreja?: Igreja;
}

export interface Usuario {
  id: number;
  nome: string;
  primeiroNome: string;
  email: string;
  iniciais: string;
  funcao: string;
  ministerio: string;
  avatar: string | null;
  perfil?: Perfil;
  instrumentos?: string[];
  dataMembro?: string; // formato ISO: YYYY-MM-DD
  membros?: MembroIgreja[];
}

export interface PerfilForm {
  nome: string;
  email: string;
  funcao: string;
  ministerio: string;
  avatar?: string | null;
}

export interface PerfilEditavel {
  instrumentos: string[];
  dataMembro: string;
  avatar?: string | null;
}

export interface UpdatePerfilForm {
  nome?: string;
  email?: string;
  funcao?: string;
  ministerio?: string;
  avatar?: string | null;
  instrumentos?: string[];
  dataMembro?: string;
}

export interface UpdateUsuarioAdminForm {
  funcao: string;
  ministerio: string;
  perfil: Perfil;
  instrumentos: string[];
  igrejas: { igrejaId: number; perfil: Perfil }[];
}

export interface Stat {
  icon: string;
  label: string;
  value: number;
  color: string;
}

export interface PerfilStats {
  cultosParticipados: number;
  musicasConfirmadas: number;
  repertorios: number;
}

export interface Escalacao {
  id: number;
  mes: string;
  dia: number;
  titulo: string;
  totalMusicas: number;
  totalParticipacoes: number;
  horario: string;
  repertorioId: number;
  /** Resposta do usuário ao pedido de presença (só vem quando a escala pede confirmação). */
  statusPresenca?: StatusPresenca;
  pedirConfirmacao?: boolean;
}

export interface Tag {
  id: number;
  nome: string;
  cor: string;
}

export type TipoMusica =
  | 'Adoracao'
  | 'Solo'
  | 'Ofertorio'
  | 'Abertura'
  | 'DistribuicaoElementos'
  | 'Apelo';

export interface Musica {
  id: number;
  titulo: string;
  artista: string;
  tom: string;
  tomFeminino: string;
  bpm: number;
  tags: string[];
  tipos: TipoMusica[];
  linkYoutube: string;
  linkSpotify: string;
  observacoes: string;
  ultimoUso: string | null;
  criadoEm: string;
  formato?: FormatoMusica;
  origem?: OrigemMusica;
  capaUrl?: string | null;
  externoId?: string | null;
  isrc?: string | null;
  duracaoSeg?: number | null;
  versoes?: MusicaVersao[];
  partes?: MedleyParte[];
  /** Só nos medleys: tom de cada parte, na ordem ('?' quando não se sabe). */
  sequenciaTons?: string[];
}

export type FormatoMusica = 'musica' | 'medley';
export type OrigemMusica = 'manual' | 'deezer' | 'importacao';

export interface ReferenciaMusica {
  descricao: string;
  url: string;
}

/** O que os repertórios trazem de cada versão. */
export interface MusicaVersaoResumo {
  id: number;
  nome: string;
  principal: boolean;
  tom: string;
  tomFeminino: string;
}

/** Arranjo da música (Original, Acústico, tom da cantora…). Os campos antigos de `Musica` espelham a principal. */
export interface MusicaVersao extends MusicaVersaoResumo {
  musicaId: number;
  bpm: number;
  duracaoSeg: number | null;
  tipos: TipoMusica[];
  linkYoutube: string;
  linkSpotify: string;
  linkCifra: string;
  referencias: ReferenciaMusica[];
  observacoes: string;
  ordem: number;
}

export interface MedleyParte {
  musicaId: number;
  ordem: number;
  titulo: string;
  /** Tom escolhido para a parte; vazio usa o da versão ou da música. */
  tom: string | null;
  trecho: string | null;
  versaoNome: string | null;
  tomEfetivo: string | null;
  id?: number;
  versaoId?: number | null;
  artista?: string;
  capaUrl?: string | null;
}

export interface VersaoMusicaForm {
  id?: number;
  nome: string;
  principal: boolean;
  tom: string;
  tomFeminino: string;
  bpm?: number;
  duracaoSeg?: number;
  tipos: TipoMusica[];
  linkYoutube: string;
  linkSpotify: string;
  linkCifra: string;
  referencias: ReferenciaMusica[];
  observacoes: string;
}

export interface MedleyParteForm {
  musicaId: number;
  versaoId?: number;
  tom?: string;
  trecho?: string;
}

// ─── Catálogo gospel (Deezer filtrado no back) ───────────────────────────────

export interface FaixaExterna {
  externoId: string;
  titulo: string;
  tituloCompleto: string;
  /** Ex.: "Ao Vivo" quando o título vem como "Bondade de Deus (Ao Vivo)". */
  versaoSugerida: string | null;
  artista: string;
  artistaId: string;
  album: string;
  capaUrl: string | null;
  capaGrandeUrl: string | null;
  duracaoSeg: number;
  previewUrl: string | null;
  link: string;
  jaNaBiblioteca: boolean;
  musicaId: number | null;
}

export interface SugestaoBpm {
  bpm?: number;
  tom?: string;
  fonte: 'GetSongBPM' | 'Deezer';
  link: string;
}

export interface FaixaDetalhe extends FaixaExterna {
  isrc: string | null;
  sugestoes: SugestaoBpm | null;
}

export interface ResultadoCatalogo {
  biblioteca: Musica[];
  externas: FaixaExterna[];
  /** Resultados escondidos por não serem do meio gospel. */
  ocultas: number;
  fonte: string;
  indisponivel: boolean;
}

export type StatusArtistaCatalogo = 'automatico' | 'confiavel' | 'bloqueado';
export type FiltroCuradoria = 'revisar' | 'confiavel' | 'bloqueado';

export interface ArtistaCatalogo {
  id: number;
  externoId: string;
  nome: string;
  status: StatusArtistaCatalogo;
  albunsGospel: number;
  albunsOutros: number;
  atualizadoEm: string;
  confiavelAutomatico: boolean;
}

export type StatusLinhaImportacao = 'ok' | 'duplicada' | 'erro';

export interface LinhaImportacao {
  linha: number;
  status: StatusLinhaImportacao;
  titulo: string;
  artista: string;
  versao: string;
  formato: FormatoMusica;
  mensagem?: string;
  musicaId?: number;
}

export interface RelatorioImportacao {
  simulacao: boolean;
  resumo: { linhas: number; musicas: number; medleys: number; versoes: number; duplicadas: number; erros: number };
  linhas: LinhaImportacao[];
}

export interface MusicaHistoricoItem {
  repertorioId: number;
  nome: string;
  dataCulto: string;
  tipoCulto: string;
}

/** Quando e quantas vezes a música foi tocada nos repertórios da igreja (GET /musicas/uso). */
export interface UsoMusica {
  musicaId: number;
  /** Último culto já realizado com a música (AAAA-MM-DD). */
  ultimaVez: string | null;
  /** Próximo culto já agendado com a música (AAAA-MM-DD). */
  proximaVez: string | null;
  vezesNoPeriodo: number;
}

export interface MusicaForm {
  titulo: string;
  artista: string;
  observacoes: string;
  /** Campos antigos (versão principal); com `versoes` preenchido não precisam vir. */
  tom?: string;
  tomFeminino?: string;
  bpm?: number | null;
  tags?: string[];
  tipos?: TipoMusica[];
  linkYoutube?: string;
  linkSpotify?: string;
  formato?: FormatoMusica;
  origem?: OrigemMusica;
  externoId?: string;
  /** null remove a capa (na edição). */
  capaUrl?: string | null;
  isrc?: string;
  duracaoSeg?: number;
  versoes?: VersaoMusicaForm[];
  /** Medley: partes na ordem (2 ou mais, a mesma música pode repetir). */
  partes?: MedleyParteForm[];
}

export type StatusRepertorio =
  | 'aguardando_aprovacao'
  | 'aprovado'
  | 'reprovado';

export interface AprovacaoRepertorio {
  id: number;
  repertorioId: number;
  pastorId: number;
  pastor?: Usuario;
  status: 'aprovado' | 'reprovado';
  motivo?: string;
  data: string;
}

/** Vestimenta e cores combinadas para o culto (ex.: Camisa → branco e azul). */
export interface PaletaCoresItem {
  descricao: string;
  /** Cores no formato #RRGGBB. */
  cores: string[];
  /** Nome dado pela pessoa a uma cor fora da lista pronta (#RRGGBB → nome). */
  nomes?: Record<string, string>;
}

export interface Repertorio {
  id: number;
  nome: string;
  dataCulto: string;
  horario?: string;
  horarioFim?: string;
  tipoCulto: string;
  localCulto?: string;
  aviso?: string;
  paletaCores?: PaletaCoresItem[] | null;
  /** Os escalados confirmam se poderão participar. Escalas antigas vêm com false. */
  pedirConfirmacao?: boolean;
  status: StatusRepertorio;
  igrejaId?: number;
  aprovacao?: AprovacaoRepertorio;
  escalacoes?: EscalacaoMusico[];
  musicasIds: number[];
  musicas?: MusicaRepertorio[];
  blocos?: BlocoRepertorio[];
  criadoEm: string;
}

export interface RepertorioForm {
  nome: string;
  dataCulto: string;
  horario?: string;
  horarioFim?: string;
  tipoCulto: string;
  localCulto?: string;
  aviso?: string;
  /** Enviar [] remove a paleta; omitir mantém a atual. */
  paletaCores?: PaletaCoresItem[];
  pedirConfirmacao?: boolean;
  status: StatusRepertorio;
  igrejaId?: number;
  blocos?: BlocoRepertorioItem[];
  musicas?: MusicaRepertorioItem[];
}

export interface ApiResponse<T> {
  data: T;
  sucesso: boolean;
  mensagem: string;
  timestamp: string;
}

export interface PageResponse<T> {
  conteudo: T[];
  total: number;
  pagina: number;
  tamanhoPagina: number;
}

// ─── Escalação e Confirmações ─────────────────────────────────────────────────

export type StatusConfirmacao = 'conhece' | 'nao_conhece' | 'pendente';

/** Um músico/cantor escalado para uma música específica de um repertório. */
export interface CantorescaladoItem {
  id: number;
  nome: string;
  email: string;
  perfil?: Perfil;
  instrumentos?: string[];
}

/** Um músico escalado com instrumento específico. */
export interface MusicoEscaladoItem extends CantorescaladoItem {
  instrumento: string;
}

/** Uma música dentro de um repertório, com cantores e músicos escalados. */
export interface MusicaRepertorio extends Omit<Musica, 'versoes'> {
  tomOverride: string | null;
  versoes?: MusicaVersaoResumo[];
  /** Versão escolhida para este culto (vazio = principal). */
  versaoId?: number | null;
  versao?: Omit<MusicaVersaoResumo, 'principal'> | null;
  /** Tom do culto > tom da versão escolhida > tom da música. */
  tomEfetivo?: string;
  cantores: CantorescaladoItem[];
  musicos: MusicoEscaladoItem[];
  /** Quem conduz a música neste culto (sempre alguém escalado nela). */
  conducao?: { id: number; nome: string } | null;
}

/** Item de música para envio no formulário de criação/edição de repertório. */
export interface MusicaRepertorioItem {
  musicaId: number;
  versaoId?: number;
  tomOverride?: string;
  cantores?: number[];
  musicos?: { usuarioId: number; instrumento: string }[];
  /** Quem conduz a música; `null` tira a condução e omitir mantém a gravada. */
  conducaoId?: number | null;
}

/** Bloco de músicas dentro de um repertório (ex: Abertura, Adorações, Solo…). */
export interface BlocoRepertorioItem {
  nome: string;
  descricao?: string;
  musicas: MusicaRepertorioItem[];
}

/** Bloco formatado retornado pela API, com músicas completas. */
export interface BlocoRepertorio {
  id: number;
  nome: string;
  descricao: string | null;
  ordem: number;
  musicas: MusicaRepertorio[];
}

/** Um item de música dentro de uma escalação de músico, com instrumento. */
export interface MusicaEscaladaItem {
  musicaId: number;
  instrumento: string;
  musica?: Musica;
}

/** Registro de escalação de um músico em um repertório. */
export interface EscalacaoMusico {
  id: number;
  repertorioId: number;
  usuarioId: number;
  usuario?: Usuario;
  musicasEscaladas: MusicaEscaladaItem[];
  statusPresenca?: StatusPresenca;
  motivoRecusa?: string | null;
  respondidoEm?: string | null;
}

/** Resposta de presença na escala: o músico confirma que poderá participar ou recusa. */
export type StatusPresenca = 'pendente' | 'confirmado' | 'recusado';

export interface PresencaForm {
  status: 'confirmado' | 'recusado';
  motivo?: string;
}

export interface PresencaResposta {
  repertorioId: number;
  statusPresenca: StatusPresenca;
  motivoRecusa: string | null;
  respondidoEm: string | null;
}

export interface ResumoPresenca {
  total: number;
  confirmados: number;
  pendentes: number;
  recusados: number;
}

/** Formulário para escalar um músico em um repertório. */
export interface EscalacaoMusicoForm {
  repertorioId: number;
  usuarioId: number;
  musicasEscaladas: { musicaId: number; instrumento: string }[];
}

/** Registro de confirmação de uma música por um músico. */
export interface ConfirmacaoMusica {
  id: number;
  escalacaoMusicoId: number;
  musicaId: number;
  musica?: Musica;
  status: StatusConfirmacao;
}

/** Formulário para confirmar ou negar conhecimento de uma música. */
export interface ConfirmacaoForm {
  escalacaoMusicoId: number;
  musicaId: number;
  status: 'conhece' | 'nao_conhece';
}

/** Música enriquecida com instrumento e status de confirmação. */
export interface MusicaComConfirmacao {
  musica: Musica;
  instrumento: string;
  confirmacao: StatusConfirmacao;
}

/** Visão detalhada do músico ao abrir uma escalação. */
export interface DetalheEscalacao {
  repertorio: Repertorio;
  escalacaoMusico: EscalacaoMusico;
  musicasComConfirmacao: MusicaComConfirmacao[];
}

/** Confirmações de um músico específico num repertório (visão do líder). */
export interface ConfirmacaoPorMusico {
  usuario: Usuario;
  statusPresenca?: StatusPresenca;
  motivoRecusa?: string | null;
  respondidoEm?: string | null;
  musicasComConfirmacao: MusicaComConfirmacao[];
}

/** Visão geral das confirmações de todos os músicos de um repertório (visão do líder). */
export interface VisaoGeralConfirmacoes {
  repertorioId: number;
  /** Quando false, a presença não é pedida nem cobrada. */
  pedirConfirmacao?: boolean;
  totalMusicos: number;
  totalConhecem: number;
  totalNaoConhecem: number;
  totalPendentes: number;
  /** Zerado quando a escala não pede confirmação de presença. */
  presenca?: ResumoPresenca;
  porMusico: ConfirmacaoPorMusico[];
}

// ─── Disponibilidade e indisponibilidades ─────────────────────────────────────

export type StatusDisponibilidade = 'disponivel' | 'indisponivel' | 'escalado_no_dia';

/** Situação de um membro da igreja numa data (GET /igrejas/:id/disponibilidade). */
export interface DisponibilidadeMembro {
  usuarioId: number;
  status: StatusDisponibilidade;
  /** Motivo informado pela pessoa. */
  motivo: string | null;
  /** Período da indisponibilidade ("24/12 a 27/12") ou culto em que já está escalada no dia. */
  detalhe: string | null;
  escalasNoPeriodo: number;
  /** AAAA-MM-DD */
  ultimaEscala: string | null;
}

/** Quem pode assumir o lugar de alguém na escala. */
export interface SubstitutoSugerido extends DisponibilidadeMembro {
  nome: string;
  avatar: string | null;
  funcao: string;
  instrumentos: string[];
  funcoes: string[];
}

/** Período em que o usuário não pode ser escalado. Datas no formato AAAA-MM-DD. */
export interface Indisponibilidade {
  id: number;
  dataInicio: string;
  dataFim: string;
  motivo: string | null;
  criadoEm: string;
}

export interface IndisponibilidadeForm {
  dataInicio: string;
  dataFim: string;
  motivo?: string;
}

/** Escala em que a pessoa já estava quando informou a indisponibilidade. */
export interface EscalaNoPeriodo {
  repertorioId: number;
  nome: string;
  dataCulto: string;
  horario: string | null;
}

export interface IndisponibilidadeSalva extends Indisponibilidade {
  escalas: EscalaNoPeriodo[];
}

// ─── Notificações ─────────────────────────────────────────────────────────────

export type TipoNotificacao =
  | 'escalacao'
  | 'confirmacao'
  | 'aviso'
  | 'sistema'
  | 'lembrete_culto'
  | 'lembrete_culto_hora'
  | 'repertorio_alterado'
  | 'repertorio_aprovado'
  | 'repertorio_reprovado'
  | 'repertorio_pendente_aprovacao'
  | 'confirmacao_pendente'
  | 'musico_confirmou'
  | 'presenca_recusada'
  | 'lembrete_presenca'
  | 'analise_acordes_concluida'
  | 'analise_acordes_falhou';

export interface Notificacao {
  id: number;
  usuarioId: number;
  titulo: string;
  mensagem: string;
  tipo: TipoNotificacao;
  lida: boolean;
  criadoEm: string;
  referenciaId?: number;
  referenciaTipo?: string;
}

// ─── Geração automática de escalas ────────────────────────────────────────────

export type EstrategiaEquipe = 'equilibrada' | 'rodizio' | 'manter_base';
export type EstrategiaMusicas = 'rodizio' | 'mais_tocadas' | 'equilibrio';

/** Parâmetros da geração (os mesmos que podem ser salvos como padrão do culto). */
export interface ConfigGeracao {
  estrategiaEquipe: EstrategiaEquipe;
  estrategiaMusicas: EstrategiaMusicas;
  /** Pessoas por função ('Vocal', 'Violão'…). */
  vagas: Record<string, number>;
  /** Músicas por momento ('Abertura', 'Adorações'…). */
  momentos: Record<string, number>;
  /** Não repetir músicas tocadas (ou já agendadas) nas últimas N semanas. */
  evitarSemanas: number;
  /** Período de análise do histórico: 1, 3, 6 ou 12 meses. */
  periodoMeses: number;
}

/** GET /escalas/parametros: o que a tela de parâmetros precisa. */
export interface ParametrosGeracaoInfo {
  funcoesDisponiveis: { funcao: string; membros: number }[];
  vagasPadrao: Record<string, number>;
  momentosPadrao: Record<string, number>;
  /** Última escala do mesmo culto, usada como modelo. */
  baseadoEm: { repertorioId: number; nome: string; dataCulto: string } | null;
  preferencia: ConfigGeracao | null;
  escalasDoCulto: number;
  /** Menos de 4 escalas do culto: o histórico é pouco para sugerir com confiança. */
  poucoHistorico: boolean;
}

export interface AlternativaMusicaSugerida {
  musicaId: number;
  titulo: string;
  artista: string;
  tom: string;
  motivos: string[];
}

export interface MusicaSugerida extends AlternativaMusicaSugerida {
  momento: string;
  alternativas: AlternativaMusicaSugerida[];
}

export interface AlternativaMembroSugerido {
  usuarioId: number;
  nome: string;
  motivos: string[];
}

export interface MembroSugerido extends AlternativaMembroSugerido {
  funcao: string;
  alternativas: AlternativaMembroSugerido[];
}

/** Rascunho gerado para uma data. Nada é gravado até o ministro enviar pelo assistente. */
export interface SugestaoEscala {
  /** Na ordem do culto. */
  musicas: MusicaSugerida[];
  equipe: MembroSugerido[];
  avisos: string[];
  poucoHistorico: boolean;
  parametros: ConfigGeracao & { data: string };
}

export interface PedidoSugestao extends Partial<ConfigGeracao> {
  igrejaId: number;
  tipoCultoId?: number;
  /** AAAA-MM-DD */
  data: string;
  /** "Gerar outra sugestão": evita repetir as escolhas anteriores. */
  penalizar?: { musicaIds: number[]; usuarioIds: number[] };
  /** Escala em edição, ignorada no histórico e nos conflitos do dia. */
  excluirRepertorioId?: number;
}

export interface PedidoSugestaoMes extends Partial<ConfigGeracao> {
  igrejaId: number;
  tipoCultoId: number;
  /** AAAA-MM */
  mes: string;
}

export interface SugestaoDoMes {
  escalas: {
    /** AAAA-MM-DD */
    data: string;
    passada?: boolean;
    jaExiste?: { id: number; nome: string };
    sugestao?: SugestaoEscala;
  }[];
}

// ─── Detecção de acordes ──────────────────────────────────────────────────────

export type StatusAnaliseAcordes = 'pendente' | 'processando' | 'concluida' | 'falhou';
export type OrigemAnaliseAcordes = 'youtube' | 'upload';
export type MotivoFalhaAnalise =
  | 'download_bloqueado'
  | 'video_indisponivel'
  | 'duracao_excedida'
  | 'formato_invalido'
  | 'erro_analise'
  | 'tempo_esgotado'
  | 'servidor_ocupado'
  | 'worker_indisponivel';

export interface TrechoAcordeApi {
  inicio: number;
  fim: number;
  /** "N" = sem acorde. */
  acorde: string;
}

/** Item de "Minhas análises" (sem os acordes). */
export interface ResumoAnaliseAcordes {
  id: number;
  origem: OrigemAnaliseAcordes;
  youtubeId: string | null;
  linkReferencia: string | null;
  titulo: string | null;
  duracaoSeg: number | null;
  tomDetectado: string | null;
  bpm: number | null;
  status: StatusAnaliseAcordes;
  motivoFalha: MotivoFalhaAnalise | null;
  criadoEm: string;
  atualizadoEm: string;
  solicitadoEm: string;
}

export interface AnaliseAcordes extends Omit<ResumoAnaliseAcordes, 'solicitadoEm'> {
  hashArquivo: string | null;
  mensagemErro: string | null;
  acordes: TrechoAcordeApi[] | null;
  batidas: number[] | null;
  versaoAnalisador: string | null;
  iniciadoEm: string | null;
}

export interface ListaAnalisesAcordes {
  conteudo: ResumoAnaliseAcordes[];
  total: number;
  pagina: number;
  tamanhoPagina: number;
  cota: { usadas: number; limite: number };
}
