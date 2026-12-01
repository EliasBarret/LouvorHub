import { PerfilMembro } from '@prisma/client';
import { funcaoDoInstrumento, funcoesDoMembro } from './funcoes';

describe('funcoes', () => {
  it('trata Voz, Vocais e Cantor como vocal, sem diferenciar maiúsculas e acentos', () => {
    expect(
      ['Voz', 'vocais', 'Cantor', ' CANTORA ', 'Vocal'].map(
        funcaoDoInstrumento,
      ),
    ).toEqual(['Vocal', 'Vocal', 'Vocal', 'Vocal', 'Vocal']);
    expect(funcaoDoInstrumento(' Violão ')).toBe('Violão');
  });

  it('soma o vocal ao perfil Cantor e não repete funções', () => {
    expect(funcoesDoMembro(['Violão', 'Voz'], [PerfilMembro.Musico])).toEqual([
      'Violão',
      'Vocal',
    ]);
    expect(
      funcoesDoMembro([], [PerfilMembro.Musico, PerfilMembro.Cantor]),
    ).toEqual(['Vocal']);
    expect(funcoesDoMembro(['Voz', 'Vocais'], [PerfilMembro.Cantor])).toEqual([
      'Vocal',
    ]);
    expect(funcoesDoMembro([' ', 'Teclado'], [])).toEqual(['Teclado']);
  });
});
