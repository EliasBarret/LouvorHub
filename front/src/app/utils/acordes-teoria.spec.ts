import {
  acordeExibido,
  partesDoAcorde,
  simplificarAcorde,
  transporAcorde,
  transporTom,
  usaBemois,
} from './acordes-teoria';

describe('acordes-teoria', () => {
  describe('transporAcorde', () => {
    it('transpõe raiz e baixo invertido', () => {
      expect(transporAcorde('D/F#', 2)).toBe('E/G#');
      expect(transporAcorde('C/E', -1, true)).toBe('B/Eb');
    });

    it('mantém a qualidade do acorde', () => {
      expect(transporAcorde('Em7', -2, true)).toBe('Dm7');
      expect(transporAcorde('Bbmaj7', 1)).toBe('Bmaj7');
      expect(transporAcorde('C#m7b5', 1)).toBe('Dm7b5');
    });

    it('usa a grafia pedida para notas alteradas', () => {
      expect(transporAcorde('A', 1)).toBe('A#');
      expect(transporAcorde('A', 1, true)).toBe('Bb');
    });

    it('dá a volta na oitava nos dois sentidos', () => {
      expect(transporAcorde('B', 1)).toBe('C');
      expect(transporAcorde('C', -1)).toBe('B');
      expect(transporAcorde('G', 12)).toBe('G');
      expect(transporAcorde('G', -11)).toBe('G#');
    });

    it('não mexe em "N" nem em rótulos desconhecidos', () => {
      expect(transporAcorde('N', 3)).toBe('N');
      expect(transporAcorde('xyz', 3)).toBe('xyz');
    });
  });

  describe('transporTom', () => {
    it('usa a grafia usual dos tons', () => {
      expect(transporTom('G', 3)).toBe('Bb');
      expect(transporTom('G', -1)).toBe('F#');
      expect(transporTom('Em', 2)).toBe('F#m');
      expect(transporTom('Am', 1)).toBe('Bbm');
      expect(transporTom('Db', 0)).toBe('Db');
    });
  });

  it('usaBemois', () => {
    expect(usaBemois('F')).toBeTrue();
    expect(usaBemois('Bb')).toBeTrue();
    expect(usaBemois('Dm')).toBeTrue();
    expect(usaBemois('G')).toBeFalse();
    expect(usaBemois('F#m')).toBeFalse();
  });

  describe('simplificarAcorde', () => {
    it('reduz à tríade', () => {
      expect(simplificarAcorde('Cadd9')).toBe('C');
      expect(simplificarAcorde('Am7')).toBe('Am');
      expect(simplificarAcorde('D/F#')).toBe('D');
      expect(simplificarAcorde('Gmaj7')).toBe('G');
      expect(simplificarAcorde('Bdim7')).toBe('Bdim');
      expect(simplificarAcorde('Dsus4')).toBe('D');
      expect(simplificarAcorde('N')).toBe('N');
    });
  });

  describe('partesDoAcorde', () => {
    it('separa raiz, menor, extensão e baixo', () => {
      expect(partesDoAcorde('F#m7/E')).toEqual({ raiz: 'F#', menor: true, extensao: '7', baixo: 'E' });
      expect(partesDoAcorde('Cmaj7')).toEqual({ raiz: 'C', menor: false, extensao: 'maj7', baixo: null });
      expect(partesDoAcorde('N')).toBeNull();
    });
  });

  describe('acordeExibido', () => {
    const base = { tomOriginal: 'G', transposicao: 0, capotraste: 0, simplificar: false };

    it('sem ajustes mostra o acorde detectado', () => {
      expect(acordeExibido('D/F#', base)).toBe('D/F#');
    });

    it('transposição para um tom com bemóis usa bemóis', () => {
      // G + 3 = Bb: D/F# vira F/A, C vira Eb.
      expect(acordeExibido('D/F#', { ...base, transposicao: 3 })).toBe('F/A');
      expect(acordeExibido('C', { ...base, transposicao: 3 })).toBe('Eb');
    });

    it('capotraste mostra a forma: soando em Bb com capo 3 toca formas de G', () => {
      expect(acordeExibido('D/F#', { ...base, transposicao: 3, capotraste: 3 })).toBe('D/F#');
      expect(acordeExibido('Em7', { ...base, capotraste: 2 })).toBe('Dm7');
    });

    it('simplificar vem depois da transposição', () => {
      expect(acordeExibido('Em7', { ...base, transposicao: 2, simplificar: true })).toBe('F#m');
    });

    it('sem tom detectado usa sustenidos', () => {
      expect(acordeExibido('A', { ...base, tomOriginal: null, transposicao: 1 })).toBe('A#');
    });
  });
});
