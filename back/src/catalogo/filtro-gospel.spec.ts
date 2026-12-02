import { classificar, ERRO_CONSULTA, Evidencias } from './filtro-gospel';

const automatico = {
  status: 'automatico' as const,
  albunsGospel: 0,
  albunsOutros: 0,
};

describe('classificar (filtro anti-secular)', () => {
  it.each<[string, Evidencias, string, string]>([
    [
      'secular (pop) sem gênero religioso no iTunes',
      { generoAlbum: 132, artista: automatico, generoItunes: 'Pop' },
      'ocultar',
      'sem_evidencia',
    ],
    [
      'álbum "Música Religiosa" (186)',
      { generoAlbum: 186, artista: automatico },
      'mostrar',
      'album_gospel',
    ],
    [
      'artista bloqueado mesmo com álbum 186',
      { generoAlbum: 186, artista: { ...automatico, status: 'bloqueado' } },
      'ocultar',
      'artista_bloqueado',
    ],
    [
      'letra explícita',
      { generoAlbum: 186, explicita: true },
      'ocultar',
      'letra_explicita',
    ],
    [
      'artista com histórico só gospel',
      { generoAlbum: 132, artista: { ...automatico, albunsGospel: 3 } },
      'mostrar',
      'artista_confiavel',
    ],
    [
      'sem evidência ainda: consulta o iTunes',
      { generoAlbum: 132, artista: automatico },
      'consultar_itunes',
      'sem_evidencia',
    ],
    [
      'iTunes diz "Cristã e gospel"',
      { generoAlbum: 132, generoItunes: 'Cristã e gospel' },
      'mostrar',
      'itunes_gospel',
    ],
    [
      'iTunes fora do ar: fail closed',
      { generoAlbum: 132, generoItunes: ERRO_CONSULTA },
      'ocultar',
      'erro_consulta',
    ],
    [
      'Deezer sem álbum e iTunes sem resultado',
      { generoAlbum: null, generoItunes: null },
      'ocultar',
      'erro_consulta',
    ],
  ])('%s', (_caso, evidencias, acao, motivo) => {
    expect(classificar(evidencias)).toEqual({ acao, motivo });
  });
});
