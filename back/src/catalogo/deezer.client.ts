import { Injectable } from '@nestjs/common';
import { obterJson } from './http';

const BASE = 'https://api.deezer.com';

export interface DeezerArtista {
  id: number;
  name: string;
  picture_medium?: string;
}

export interface DeezerAlbumResumo {
  id: number;
  title: string;
  cover_medium?: string;
  cover_big?: string;
  cover_xl?: string;
}

export interface DeezerFaixa {
  id: number;
  title: string;
  title_short?: string;
  title_version?: string;
  duration: number;
  link: string;
  preview?: string;
  explicit_lyrics?: boolean;
  isrc?: string;
  bpm?: number;
  artist: DeezerArtista;
  album: DeezerAlbumResumo;
}

export interface DeezerAlbum {
  id: number;
  genre_id: number;
  artist?: DeezerArtista;
}

interface DeezerLista<T> {
  data?: T[];
  error?: { message?: string };
}

/** API pública do Deezer: grátis, sem chave, limite de 50 req/5 s por IP. */
@Injectable()
export class DeezerClient {
  async buscarFaixas(termo: string, limite = 25): Promise<DeezerFaixa[]> {
    const url = `${BASE}/search?q=${encodeURIComponent(termo)}&limit=${limite}`;
    return this.lista(await obterJson<DeezerLista<DeezerFaixa>>(url));
  }

  /** Ranking do gênero "Música Religiosa". */
  async rankingGospel(limite = 50): Promise<DeezerFaixa[]> {
    return this.lista(
      await obterJson<DeezerLista<DeezerFaixa>>(
        `${BASE}/chart/186/tracks?limit=${limite}`,
      ),
    );
  }

  async album(id: number): Promise<DeezerAlbum> {
    return this.item(
      await obterJson<DeezerAlbum & { error?: unknown }>(`${BASE}/album/${id}`),
    );
  }

  async faixa(id: number): Promise<DeezerFaixa> {
    return this.item(
      await obterJson<DeezerFaixa & { error?: unknown }>(`${BASE}/track/${id}`),
    );
  }

  // O Deezer responde 200 com { error } quando algo dá errado.
  private lista<T>(resposta: DeezerLista<T>): T[] {
    if (resposta.error || !Array.isArray(resposta.data))
      throw new Error('Deezer indisponível');
    return resposta.data;
  }

  private item<T extends { error?: unknown }>(resposta: T): T {
    if (!resposta || resposta.error) throw new Error('Deezer indisponível');
    return resposta;
  }
}
