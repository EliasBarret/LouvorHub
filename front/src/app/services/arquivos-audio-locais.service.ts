import { Injectable } from '@angular/core';

/**
 * O áudio enviado não fica no servidor: o arquivo escolhido pelo usuário é guardado só em memória,
 * durante a sessão, para o player tocar logo depois do upload sem pedir o arquivo de novo.
 */
@Injectable({ providedIn: 'root' })
export class ArquivosAudioLocaisService {
  private readonly arquivos = new Map<number, File>();

  guardar(analiseId: number, arquivo: File): void {
    this.arquivos.set(analiseId, arquivo);
  }

  obter(analiseId: number): File | null {
    return this.arquivos.get(analiseId) ?? null;
  }
}

/** SHA-256 em hexadecimal, o mesmo que o back calcula para reconhecer o arquivo. */
export async function hashDoArquivo(arquivo: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await arquivo.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
