import { PerfilMembro } from '@prisma/client';

/** Função de quem canta. Nas escalações o vocal é gravado com o instrumento 'Cantor'. */
export const VOCAL = 'Vocal';

const SINONIMOS_VOCAL = new Set([
  'vocal',
  'vocais',
  'voz',
  'cantor',
  'cantora',
]);

const semAcento = (texto: string) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** 'Voz', 'Vocais' e 'Cantor' viram 'Vocal'; os demais instrumentos seguem como cadastrados. */
export function funcaoDoInstrumento(instrumento: string): string {
  const limpo = instrumento.trim();
  return SINONIMOS_VOCAL.has(semAcento(limpo).toLowerCase()) ? VOCAL : limpo;
}

/** Funções que a pessoa pode exercer a partir dos instrumentos e dos perfis (Cantor também é vocal). */
export function funcoesDoMembro(
  instrumentos: string[],
  perfis: PerfilMembro[],
): string[] {
  const funcoes = new Set(
    instrumentos.map(funcaoDoInstrumento).filter((funcao) => funcao.length > 0),
  );
  if (perfis.includes(PerfilMembro.Cantor)) funcoes.add(VOCAL);
  return [...funcoes];
}
