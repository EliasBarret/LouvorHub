import { acordeAtivoNoCompasso, formatarTempo, indiceNoTempo, montarCompassos, TrechoAcorde } from './acordes-grade';

describe('acordes-grade', () => {
  describe('indiceNoTempo', () => {
    const lista = [{ inicio: 0 }, { inicio: 2 }, { inicio: 5 }];

    it('acha o último item que já começou', () => {
      expect(indiceNoTempo(lista, 0)).toBe(0);
      expect(indiceNoTempo(lista, 1.9)).toBe(0);
      expect(indiceNoTempo(lista, 2)).toBe(1);
      expect(indiceNoTempo(lista, 99)).toBe(2);
    });

    it('devolve -1 antes do primeiro ou em lista vazia', () => {
      expect(indiceNoTempo(lista, -1)).toBe(-1);
      expect(indiceNoTempo([], 3)).toBe(-1);
    });
  });

  describe('montarCompassos', () => {
    // 120 BPM: batida a cada 0,5 s, compasso de 2 s.
    const batidas = Array.from({ length: 16 }, (_, i) => i * 0.5);
    const trechos: TrechoAcorde[] = [
      { inicio: 0, fim: 2, acorde: 'G' },
      { inicio: 2, fim: 3, acorde: 'D/F#' },
      { inicio: 3, fim: 4, acorde: 'Em' },
      { inicio: 4, fim: 4.2, acorde: 'A' }, // passagem: não aparece
      { inicio: 4.2, fim: 8, acorde: 'C' },
    ];

    it('agrupa 4 batidas por compasso e coloca até 4 acordes em cada um', () => {
      const compassos = montarCompassos(trechos, batidas, 120, 8);

      expect(compassos.map((c) => [c.inicio, c.fim])).toEqual([
        [0, 2],
        [2, 4],
        [4, 6],
        [6, 8],
      ]);
      expect(compassos[0].acordes).toEqual([{ acorde: 'G', inicio: 0 }]);
      expect(compassos[1].acordes).toEqual([
        { acorde: 'D/F#', inicio: 2 },
        { acorde: 'Em', inicio: 3 },
      ]);
      expect(compassos[2].acordes).toEqual([{ acorde: 'C', inicio: 4 }]);
      expect(compassos[0].batidas).toEqual([0, 0.5, 1, 1.5]);
    });

    it('cria um compasso de anacruse quando a primeira batida demora', () => {
      const atrasadas = Array.from({ length: 8 }, (_, i) => 1 + i * 0.5);
      const compassos = montarCompassos([{ inicio: 0, fim: 5, acorde: 'G' }], atrasadas, 120, 5);
      expect(compassos[0].inicio).toBe(0);
      expect(compassos[0].fim).toBe(1);
      expect(compassos[1].inicio).toBe(1);
    });

    it('estende a grade até o fim da música com o tamanho médio do compasso', () => {
      const compassos = montarCompassos(trechos, batidas.slice(0, 8), 120, 8);
      expect(compassos[compassos.length - 1].fim).toBe(8);
      expect(compassos.length).toBe(4);
    });

    it('sem batidas usa o BPM; sem BPM usa blocos de 2 s', () => {
      expect(montarCompassos(trechos, null, 60, 8).map((c) => c.inicio)).toEqual([0, 4]);
      expect(montarCompassos(trechos, [], null, 8).map((c) => c.inicio)).toEqual([0, 2, 4, 6]);
    });

    it('se nenhum acorde ocupa 1/4 do compasso, mostra o que ocupa mais tempo', () => {
      // 60 BPM: compasso de 4 s; nenhum trecho chega a 1 s.
      const [compasso] = montarCompassos(
        [
          { inicio: 0, fim: 0.5, acorde: 'A' },
          { inicio: 0.5, fim: 1.4, acorde: 'B' },
          { inicio: 1.4, fim: 2, acorde: 'C' },
          { inicio: 2, fim: 2.75, acorde: 'D' },
          { inicio: 2.75, fim: 3.5, acorde: 'E' },
          { inicio: 3.5, fim: 4, acorde: 'F' },
        ],
        null,
        60,
        4,
      );
      expect(compasso.acordes).toEqual([{ acorde: 'B', inicio: 0 }]);
    });

    it('música sem duração não tem grade', () => {
      expect(montarCompassos([], null, null, 0)).toEqual([]);
    });
  });

  it('acordeAtivoNoCompasso', () => {
    const [, segundo] = montarCompassos(
      [
        { inicio: 0, fim: 3, acorde: 'G' },
        { inicio: 3, fim: 4, acorde: 'D' },
      ],
      null,
      120,
      4,
    );
    expect(acordeAtivoNoCompasso(segundo, 2.5)).toBe(0);
    expect(acordeAtivoNoCompasso(segundo, 3.5)).toBe(1);
  });

  it('formatarTempo', () => {
    expect(formatarTempo(0)).toBe('0:00');
    expect(formatarTempo(229.7)).toBe('3:49');
    expect(formatarTempo(-3)).toBe('0:00');
  });
});
