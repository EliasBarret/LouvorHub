import { Injectable, Logger } from '@nestjs/common';
import { obterJson } from './http';
import { normalizarTexto } from './filtro-gospel';

export interface SugestaoGetSongBpm {
  bpm?: number;
  tom?: string;
  fonte: 'GetSongBPM';
  /** Os termos de uso exigem link visível para o getsongbpm.com. */
  link: string;
}

interface GetSongResultado {
  title?: string;
  uri?: string;
  tempo?: string;
  key_of?: string;
  artist?: { name?: string };
}

const BEMOL_PARA_SUSTENIDO: Record<string, string> = {
  Db: 'C#',
  Eb: 'D#',
  Gb: 'F#',
  Ab: 'G#',
  Bb: 'A#',
};

/** "C♯m" → "C#m", "B♭" → "A#"; devolve `undefined` se não for um tom reconhecível. */
export function tomGetSongBpm(chave: string | undefined): string | undefined {
  const texto = chave?.replace('♯', '#').replace('♭', 'b').trim();
  const partes = texto?.match(/^([A-G])([#b]?)(m?)$/);
  if (!partes) return undefined;
  const nota = `${partes[1]}${partes[2]}`;
  return `${BEMOL_PARA_SUSTENIDO[nota] ?? nota}${partes[3]}`;
}

/** BPM e tom como sugestão; sem GETSONGBPM_API_KEY o recurso fica desligado. */
@Injectable()
export class GetSongBpmClient {
  private readonly logger = new Logger(GetSongBpmClient.name);
  private avisou = false;

  get ativo(): boolean {
    return !!process.env.GETSONGBPM_API_KEY;
  }

  async sugerir(
    titulo: string,
    artista: string,
  ): Promise<SugestaoGetSongBpm | null> {
    const chave = process.env.GETSONGBPM_API_KEY;
    if (!chave) {
      if (!this.avisou) {
        this.logger.warn(
          'GETSONGBPM_API_KEY não configurada: sugestões de BPM/tom desligadas.',
        );
        this.avisou = true;
      }
      return null;
    }
    const lookup = encodeURIComponent(`song:${titulo} artist:${artista}`);
    const url = `https://api.getsong.co/search/?api_key=${chave}&type=both&lookup=${lookup}`;
    const { search } = await obterJson<{
      search?: GetSongResultado[] | { error?: string };
    }>(url);
    if (!Array.isArray(search)) return null;
    const artistaAlvo = normalizarTexto(artista);
    const musica =
      search.find((r) =>
        normalizarTexto(r.artist?.name ?? '').includes(artistaAlvo),
      ) ?? search[0];
    if (!musica) return null;
    const bpm = Math.round(Number(musica.tempo));
    return {
      bpm: bpm > 0 && bpm <= 300 ? bpm : undefined,
      tom: tomGetSongBpm(musica.key_of),
      fonte: 'GetSongBPM',
      link: musica.uri || 'https://getsongbpm.com',
    };
  }
}
