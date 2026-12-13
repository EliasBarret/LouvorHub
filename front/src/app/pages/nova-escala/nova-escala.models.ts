import { PaletaCoresItem, SugestaoEscala, TipoMusica } from '../../models';

/** Momentos do culto (os mesmos nomes dos blocos do formulário clássico). */
export const MOMENTOS = [
  'Abertura',
  'Adorações',
  'Ofertório',
  'Solo',
  'Apelo',
  'Pós Ceia',
  'Distribuição dos Elementos',
  'EBD',
  'Pré-culto',
  'Encerramento',
] as const;

/** Momento sugerido a partir do tipo cadastrado na música. */
export const MOMENTO_DO_TIPO: Record<TipoMusica, string> = {
  Abertura: 'Abertura',
  Adoracao: 'Adorações',
  Ofertorio: 'Ofertório',
  Solo: 'Solo',
  Apelo: 'Apelo',
  DistribuicaoElementos: 'Distribuição dos Elementos',
};

/** Momento usado quando a música não tem tipo e ainda não há música anterior. */
export const MOMENTO_PADRAO = 'Adorações';

/** Cores prontas da paleta (a pessoa também pode escolher qualquer cor). */
export const CORES_PALETA: { hex: string; nome: string }[] = [
  { hex: '#FFFFFF', nome: 'branco' },
  { hex: '#F5F0E1', nome: 'off-white' },
  { hex: '#D7CCC8', nome: 'bege' },
  { hex: '#9E9E9E', nome: 'cinza' },
  { hex: '#000000', nome: 'preto' },
  { hex: '#1E3A8A', nome: 'azul-marinho' },
  { hex: '#2196F3', nome: 'azul' },
  { hex: '#90CAF9', nome: 'azul-claro' },
  { hex: '#00897B', nome: 'verde-água' },
  { hex: '#2E7D32', nome: 'verde' },
  { hex: '#C9A227', nome: 'dourado' },
  { hex: '#F9A825', nome: 'amarelo' },
  { hex: '#FF7043', nome: 'laranja' },
  { hex: '#B71C1C', nome: 'vinho' },
  { hex: '#D81B60', nome: 'rosa' },
  { hex: '#F48FB1', nome: 'rosa-claro' },
  { hex: '#7B1FA2', nome: 'roxo' },
  { hex: '#4E342E', nome: 'marrom' },
  { hex: '#8D6E63', nome: 'caramelo' },
  { hex: '#A5D6A7', nome: 'verde-claro' },
];

export type ModoEquipe = 'mesma' | 'por_musica';

/** Pessoa e a função que ela exerce na escala ('Vocal' ou o nome do instrumento). */
export interface MembroEscalado {
  usuarioId: number;
  funcao: string;
}

/** Versão da música que pode ser escolhida para o culto. */
export interface VersaoDoRascunho {
  id: number;
  nome: string;
  principal: boolean;
  tom: string;
}

export interface MusicaDoRascunho {
  musicaId: number;
  titulo: string;
  artista: string;
  /** Momento do culto (vira o nome do bloco). */
  momento: string;
  /** Tom usado neste culto. */
  tom: string;
  /** Tom padrão da música (ou da versão escolhida), para saber se houve mudança. */
  tomPadrao: string;
  /** Versão escolhida para o culto; vazio segue a principal. */
  versaoId?: number | null;
  /** Só preenchido quando a música tem mais de uma versão. */
  versoes?: VersaoDoRascunho[];
  /** Só nos medleys: tom de cada parte, na ordem. */
  sequenciaTons?: string[];
  /** Descrição do bloco (ex.: "Larissa" no Solo), preservada ao editar escalas antigas. */
  blocoDescricao?: string;
  /**
   * Quem conduz a música. Só vale enquanto a pessoa estiver na equipe da música
   * (ver `conducaoDaMusica`); se ela sair, a condução some sozinha.
   */
  conducaoId?: number | null;
}

export type OrigemRascunho = 'zero' | 'copia' | 'automatica';

export interface RascunhoEscala {
  /** Preenchido ao editar uma escala existente. */
  repertorioId: number | null;
  igrejaId: number | null;
  tipoCultoId: number | null;
  /** Nome gravado em `Repertorio.tipoCulto`. */
  tipoCultoNome: string;
  /** AAAA-MM-DD */
  dataCulto: string;
  horario: string;
  horarioFim: string;
  /** Vazio usa o nome do culto. */
  nome: string;
  localCulto: string;
  aviso: string;
  paleta: PaletaCoresItem[];
  pedirConfirmacao: boolean;
  musicas: MusicaDoRascunho[];
  modo: ModoEquipe;
  /** Equipe de todas as músicas (modo "mesma"). */
  equipe: MembroEscalado[];
  /** Equipe de cada música, por `musicaId` (modo "por_musica"). */
  equipePorMusica: Record<number, MembroEscalado[]>;
  origem: OrigemRascunho;
  /** "Culto da Manhã · Dom 29/11", quando copiada de outra escala. */
  copiadaDe: string;
  /** Por que o gerador escolheu cada música e pessoa (só na escala gerada). */
  motivos: { musicas: Record<number, string[]>; equipe: Record<number, string[]> };
  /** Sugestão que originou a escala: parâmetros usados e alternativas para o "Trocar". */
  sugestao?: SugestaoEscala;
}

/** Membro da igreja pronto para a tela de equipe. */
export interface MembroEquipe {
  usuarioId: number;
  nome: string;
  primeiroNome: string;
  iniciais: string;
  avatar: string | null;
  /** Instrumentos e vocal que a pessoa pode exercer. */
  funcoes: string[];
}

export type NivelAlerta = 'bloqueio' | 'grave' | 'aviso';

/** Etapas do assistente: 0 Detalhes, 1 Músicas, 2 Equipe, 3 Revisão. */
export type EtapaNovaEscala = 0 | 1 | 2 | 3;

export interface AlertaRevisao {
  nivel: NivelAlerta;
  texto: string;
  /** Etapa onde o problema se resolve. */
  etapa: EtapaNovaEscala;
}

/** Escala que já existe na igreja, para avisar de duplicidade. */
export interface EscalaExistente {
  id: number;
  tipoCulto: string;
  /** AAAA-MM-DD */
  dataCulto: string;
}

/** Folhas (painéis que sobem da base no celular e viram janela no desktop). */
export type FolhaAberta =
  | { tipo: 'comecar' }
  | { tipo: 'copiar' }
  | { tipo: 'paleta' }
  | { tipo: 'musicas' }
  /** Equipe de uma música no modo "por música". */
  | { tipo: 'equipeMusica'; musicaId: number }
  /** Escalar qualquer membro em qualquer função (inclui quem não tem instrumento cadastrado). */
  | { tipo: 'pessoa'; musicaId?: number }
  /** Parâmetros da geração automática. */
  | { tipo: 'gerar' }
  /** Por que o gerador escolheu cada item. */
  | { tipo: 'criterios' }
  /** Alternativas para trocar uma música ou pessoa sugerida. */
  | { tipo: 'trocar'; item: 'musica' | 'membro'; id: number };

export type DialogoAberto =
  /** Sair do assistente (o rascunho fica salvo). */
  | { tipo: 'sair' }
  /** Enviar mesmo com problemas graves na revisão. */
  | { tipo: 'enviarComAlertas'; graves: number };
