import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { openAsBlob } from 'node:fs';

/** Cobre o cold start do worker (App Sleeping no Railway). */
const TIMEOUT_MS = 60_000;

/** O worker respondeu 503: a fila dele está cheia. */
export class WorkerOcupadoError extends Error {
  constructor() {
    super('audio-worker com a fila cheia');
  }
}

/** Envia jobs ao audio-worker (Python) pela rede privada. O resultado volta pelo webhook. */
@Injectable()
export class AudioWorkerClient {
  constructor(private config: ConfigService) {}

  private get url(): string | undefined {
    return (
      this.config.get<string>('AUDIO_WORKER_URL')?.trim().replace(/\/+$/, '') ||
      undefined
    );
  }

  private get chave(): string | undefined {
    return this.config.get<string>('AUDIO_WORKER_KEY')?.trim() || undefined;
  }

  /** Sem worker configurado nada é criado: o pedido falha antes de contar na cota. */
  garantirConfigurado(): void {
    if (!this.url || !this.chave) {
      throw new ServiceUnavailableException(
        'A detecção de acordes ainda não está disponível. Tente novamente mais tarde.',
      );
    }
  }

  async enviarYoutube(analiseId: number, youtubeId: string): Promise<void> {
    await this.postar(
      '/jobs/youtube',
      JSON.stringify({ analiseId, youtubeId }),
      {
        'Content-Type': 'application/json',
      },
    );
  }

  /** O arquivo vai em stream (openAsBlob lê do disco sob demanda), sem passar pela memória do Node. */
  async enviarArquivo(
    analiseId: number,
    caminho: string,
    nomeArquivo: string,
  ): Promise<void> {
    const corpo = new FormData();
    corpo.append('analiseId', String(analiseId));
    corpo.append('arquivo', await openAsBlob(caminho), nomeArquivo);
    await this.postar('/jobs/upload', corpo);
  }

  private async postar(
    rota: string,
    corpo: BodyInit,
    headers: Record<string, string> = {},
  ) {
    this.garantirConfigurado();
    const resposta = await fetch(`${this.url}${rota}`, {
      method: 'POST',
      body: corpo,
      headers: { ...headers, 'X-Internal-Key': this.chave! },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (resposta.status === 503) throw new WorkerOcupadoError();
    if (!resposta.ok)
      throw new Error(`audio-worker respondeu HTTP ${resposta.status}`);
  }
}
