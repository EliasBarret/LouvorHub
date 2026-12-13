import { resolverConducao } from './conducao';

describe('resolverConducao', () => {
  const musica = {
    musicaId: 10,
    cantores: [1, 2],
    musicos: [{ usuarioId: 3, instrumento: 'Violão' }],
  };

  it('grava quem está escalado como cantor ou músico', () => {
    expect(resolverConducao({ ...musica, conducaoId: 2 })).toBe(2);
    expect(resolverConducao({ ...musica, conducaoId: 3 })).toBe(3);
  });

  it('recusa quem não está escalado na música', () => {
    expect(resolverConducao({ ...musica, conducaoId: 99 })).toBe('invalida');
  });

  it('null tira a condução, mesmo havendo uma anterior', () => {
    expect(resolverConducao({ ...musica, conducaoId: null }, 1)).toBeNull();
  });

  it('omitido mantém a anterior enquanto a pessoa segue escalada', () => {
    expect(resolverConducao(musica, 1)).toBe(1);
  });

  it('omitido descarta a anterior quando a pessoa saiu da música', () => {
    expect(resolverConducao(musica, 99)).toBeNull();
    expect(resolverConducao(musica)).toBeNull();
  });
});
