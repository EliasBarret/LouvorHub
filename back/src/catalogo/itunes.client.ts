import { Injectable } from '@nestjs/common';
import { obterJson } from './http';
import { normalizarTexto } from './filtro-gospel';

interface ItunesResultado {
  trackName?: string;
  artistName?: string;
  primaryGenreName?: string;
}

/** iTunes Search: grátis, sem chave (~20 req/min). Desempate quando o álbum não tem gênero. */
@Injectable()
export class ItunesClient {
  /** Gênero da faixa correspondente, ou `null` se o iTunes não a conhece. */
  async generoDaFaixa(titulo: string, artista: string): Promise<string | null> {
    const termo = encodeURIComponent(`${titulo} ${artista}`);
    const url = `https://itunes.apple.com/search?term=${termo}&media=music&entity=song&country=BR&limit=10`;
    const { results = [] } = await obterJson<{ results?: ItunesResultado[] }>(
      url,
    );
    const tituloAlvo = normalizarTexto(titulo);
    const artistaAlvo = normalizarTexto(artista);
    const encontrada = results.find((r) => {
      const nome = normalizarTexto(r.trackName ?? '');
      const autor = normalizarTexto(r.artistName ?? '');
      return (
        nome.startsWith(tituloAlvo) &&
        (autor.includes(artistaAlvo) || artistaAlvo.includes(autor))
      );
    });
    return encontrada?.primaryGenreName ?? null;
  }
}
