import { Musica } from '../../models';
import {
  adicionarParte,
  moverParte,
  partesParaEnvio,
  ParteMedley,
  removerParte,
  sequenciaDeTons,
  temMudancaDeTom,
  tituloSugerido,
} from './cadastro-medley.dominio';

function musica(id: number, titulo: string, tom: string): Musica {
  return {
    id,
    titulo,
    artista: 'Ministério',
    tom,
    tomFeminino: '',
    bpm: 0,
    tags: [],
    tipos: [],
    linkYoutube: '',
    linkSpotify: '',
    observacoes: '',
    ultimoUso: null,
    criadoEm: '',
    versoes: [
      {
        id: id * 10,
        musicaId: id,
        nome: 'Original',
        principal: true,
        tom,
        tomFeminino: '',
        bpm: 0,
        duracaoSeg: null,
        tipos: [],
        linkYoutube: '',
        linkSpotify: '',
        linkCifra: '',
        referencias: [],
        observacoes: '',
        ordem: 0,
      },
    ],
  };
}

describe('cadastro-medley.dominio', () => {
  const bondade = musica(1, 'Bondade de Deus', 'G');
  const jireh = musica(2, 'Jeová Jireh', 'A');
  const promessas = musica(3, 'Deus de Promessas', 'D');
  const graca = musica(4, 'Tua Graça Me Basta', 'D');

  it('monta 5 partes com uma música que volta no fim como "Só refrão"', () => {
    let partes: ParteMedley[] = [];
    for (const m of [bondade, jireh, promessas, graca, bondade]) partes = adicionarParte(partes, m);

    expect(partes.length).toBe(5);
    expect(partes.map((p) => p.trecho)).toEqual(['Completa', 'Completa', 'Completa', 'Completa', 'Só refrão']);
    expect(new Set(partes.map((p) => p.chave)).size).toBe(5);
    expect(tituloSugerido(partes)).toBe('Bondade de Deus + Jeová Jireh + Deus de Promessas + Tua Graça Me Basta');
    expect(sequenciaDeTons(partes)).toEqual(['G', 'A', 'D', 'D', 'G']);
    expect(temMudancaDeTom(sequenciaDeTons(partes))).toBeTrue();

    partes = moverParte(partes, 4, -1);
    partes = removerParte(partes, 0);
    expect(partes.map((p) => p.musicaId)).toEqual([2, 3, 1, 4]);
    expect(partesParaEnvio(partes)[2]).toEqual({ musicaId: 1, versaoId: 10, trecho: 'Só refrão' });
  });

  it('não tem limite de partes', () => {
    let partes: ParteMedley[] = [];
    for (let i = 0; i < 30; i++) partes = adicionarParte(partes, i % 2 ? jireh : bondade);

    expect(partes.length).toBe(30);
    expect(partesParaEnvio(partes).length).toBe(30);
    expect(tituloSugerido(partes)).toBe('Bondade de Deus + Jeová Jireh');
  });
});
