import { DisponibilidadeMembro } from '../../../models';
import { VOCAL, compararFuncoes, funcaoDoInstrumento } from '../../../utils/funcoes';
import { MembroEquipe, MembroEscalado } from '../nova-escala.models';

const CORES_AVATAR = [
  '#6941C6', '#067647', '#C11574', '#175CD3', '#B54708', '#B42318', '#0E7090',
  '#4E5BA6', '#80624E', '#027A48', '#C4320A', '#5925DC', '#3E4784',
];

/** Cor estável de cada pessoa nos avatares de iniciais. */
export const corDoAvatar = (usuarioId: number): string => CORES_AVATAR[Math.abs(usuarioId) % CORES_AVATAR.length];

/** Pessoa escalada pronta para os chips e resumos. */
export interface PessoaEscalada {
  usuarioId: number;
  funcao: string;
  nome: string;
  primeiroNome: string;
  iniciais: string;
  avatar: string | null;
}

export function pessoaEscalada(escalado: MembroEscalado, membros: Map<number, MembroEquipe>): PessoaEscalada {
  const membro = membros.get(escalado.usuarioId);
  return {
    usuarioId: escalado.usuarioId,
    funcao: escalado.funcao,
    nome: membro?.nome ?? `Usuário #${escalado.usuarioId}`,
    primeiroNome: membro?.primeiroNome ?? `#${escalado.usuarioId}`,
    iniciais: membro?.iniciais ?? '?',
    avatar: membro?.avatar ?? null,
  };
}

/** O que a pessoa tem na data da escala: indisponibilidade informada ou outro culto no mesmo dia. */
export interface SituacaoNaData {
  tipo: 'indisponivel' | 'conflito';
  /** Texto do selo. */
  texto: string;
  /** Complemento da confirmação, como "05/12 a 08/12 · Viagem". */
  detalhe: string;
}

export function situacaoNaData(disponibilidade: DisponibilidadeMembro | undefined): SituacaoNaData | null {
  if (disponibilidade?.status === 'indisponivel') {
    const motivo = disponibilidade.motivo ? ` · ${disponibilidade.motivo}` : '';
    const detalhe = `${disponibilidade.detalhe ?? 'período informado'}${motivo}`;
    return { tipo: 'indisponivel', texto: `Indisponível · ${detalhe}`, detalhe };
  }
  if (disponibilidade?.status === 'escalado_no_dia') {
    const detalhe = disponibilidade.detalhe ?? '';
    return { tipo: 'conflito', texto: `Já em outro culto no dia${detalhe ? ` · ${detalhe}` : ''}`, detalhe };
  }
  return null;
}

/** Escalar de verdade (ainda não confirmado) alguém indisponível. */
export interface EscalaPendente {
  usuarioId: number;
  nome: string;
  funcao: string;
  detalhe: string;
}

/**
 * Escalar alguém indisponível pede confirmação. Tirar da equipe, ou só trocar a função de quem
 * já está nela, não pede.
 */
export function pedidoDeConfirmacao(
  membro: MembroEquipe,
  funcao: string,
  situacao: SituacaoNaData | null,
  equipe: MembroEscalado[],
): EscalaPendente | null {
  if (situacao?.tipo !== 'indisponivel' || equipe.some((e) => e.usuarioId === membro.usuarioId)) return null;
  return { usuarioId: membro.usuarioId, nome: membro.nome, funcao, detalhe: situacao.detalhe };
}

/** Funções para quem não tem (ou quer outra) função cadastrada: o vocal e os instrumentos da igreja. */
export function funcoesDaIgreja(instrumentos: string[]): string[] {
  const funcoes = new Set([VOCAL, ...instrumentos.map(funcaoDoInstrumento)]);
  funcoes.delete('');
  return [...funcoes].sort(compararFuncoes);
}

/** Minúsculas e sem acentos, para buscar por nome. */
export const normalizarBusca = (texto: string): string =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
