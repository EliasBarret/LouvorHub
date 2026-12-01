import { MembroIgreja, Perfil } from '../models';

/** Função de quem canta. Na API o vocal é gravado como instrumento 'Cantor' (campo `cantores`). */
export const VOCAL = 'Vocal';

const SINONIMOS_VOCAL = new Set(['vocal', 'vocais', 'voz', 'cantor', 'cantora']);

const semAcento = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** 'Voz', 'Vocais' e 'Cantor' viram 'Vocal'; os demais instrumentos seguem como cadastrados. */
export function funcaoDoInstrumento(instrumento: string): string {
  const limpo = instrumento.trim();
  return SINONIMOS_VOCAL.has(semAcento(limpo).toLowerCase()) ? VOCAL : limpo;
}

/** Funções que a pessoa pode exercer: seus instrumentos e, se for Cantor, o vocal. */
export function funcoesDoMembro(instrumentos: string[], perfis: (Perfil | undefined)[]): string[] {
  const funcoes = new Set(instrumentos.map(funcaoDoInstrumento).filter((funcao) => funcao.length > 0));
  if (perfis.includes('Cantor')) funcoes.add(VOCAL);
  return [...funcoes];
}

export function funcoesDoMembroIgreja(membro: MembroIgreja): string[] {
  return funcoesDoMembro(membro.usuario?.instrumentos ?? [], [membro.usuario?.perfil, membro.perfil]);
}

/** Ordem em que as funções aparecem nas listas (as demais vêm depois, em ordem alfabética). */
export const ORDEM_FUNCOES = [
  VOCAL, 'Violão', 'Guitarra', 'Baixo', 'Teclado', 'Bateria',
  'Percussão', 'Cajon', 'Pandeiro', 'Flauta', 'Saxofone', 'Trompete', 'Violino', 'Gaita',
];

export function compararFuncoes(a: string, b: string): number {
  const ia = ORDEM_FUNCOES.indexOf(a);
  const ib = ORDEM_FUNCOES.indexOf(b);
  if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  return a.localeCompare(b, 'pt-BR');
}

const ICONES: Record<string, string> = {
  [VOCAL]: 'mic',
  'Violão': 'music_note',
  Guitarra: 'music_note',
  Baixo: 'music_note',
  Teclado: 'piano',
  Bateria: 'album',
  'Percussão': 'album',
  Cajon: 'album',
  Pandeiro: 'album',
};

export function iconeDaFuncao(funcao: string): string {
  return ICONES[funcao] ?? 'music_note';
}
