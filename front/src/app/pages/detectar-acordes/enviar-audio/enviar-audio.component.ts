import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnInit,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { AnaliseAcordes } from '../../../models';
import { AcordesService, TAMANHO_MAXIMO_AUDIO } from '../../../services/acordes.service';
import { ArquivosAudioLocaisService } from '../../../services/arquivos-audio-locais.service';
import { mensagemDoErro } from '../../../utils/mensagem-erro';
import { ehLinkYoutube } from '../link-youtube';

const EXTENSOES = ['.mp3', '.m4a', '.aac', '.wav', '.ogg', '.oga', '.opus', '.flac', '.webm', '.mp4'];

export function ehArquivoDeAudio(arquivo: Pick<File, 'name' | 'type'>): boolean {
  const nome = arquivo.name.toLowerCase();
  return arquivo.type.startsWith('audio/') || EXTENSOES.some((ext) => nome.endsWith(ext));
}

export function tamanhoLegivel(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Folha "Enviar áudio": modal no desktop, bottom sheet no celular. */
/** Texto da falha do envio; erros de multipart do back ("Multipart: ...") viram uma frase legível. */
export function mensagemDeFalhaNoEnvio(falha: unknown, tamanhoMaximo: string): string {
  if (falha instanceof HttpErrorResponse) {
    if (falha.status === 413) return `O arquivo passa do limite de ${tamanhoMaximo}.`;
    if (falha.status === 0) return 'Sem conexão com o servidor. Confira a internet e tente novamente.';
    if (falha.status === 400 && /^Multipart/i.test(mensagemDoErro(falha, ''))) {
      return 'O arquivo não chegou completo ao servidor. Tente enviar de novo.';
    }
  }
  return mensagemDoErro(falha, 'Não foi possível enviar o áudio. Tente novamente.');
}

@Component({
  selector: 'app-enviar-audio',
  templateUrl: './enviar-audio.component.html',
  styleUrls: ['../acordes-comum.scss', './enviar-audio.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EnviarAudioComponent implements OnInit {
  private readonly acordes = inject(AcordesService);
  private readonly arquivosLocais = inject(ArquivosAudioLocaisService);
  private readonly destroyRef = inject(DestroyRef);

  /** Link do YouTube que já chega preenchido (ex.: vindo de uma falha de download). */
  readonly linkInicial = input('');
  readonly fechado = output<void>();
  readonly enviado = output<AnaliseAcordes>();

  private readonly seletor = viewChild<ElementRef<HTMLInputElement>>('seletor');

  protected readonly tamanhoMaximo = tamanhoLegivel(TAMANHO_MAXIMO_AUDIO);
  protected readonly arquivo = signal<File | null>(null);
  protected readonly link = signal('');
  protected readonly progresso = signal<number | null>(null);
  protected readonly erro = signal('');
  protected readonly arrastando = signal(false);
  protected readonly tamanhoLegivel = tamanhoLegivel;

  private envio: Subscription | null = null;

  ngOnInit(): void {
    this.link.set(this.linkInicial());
  }

  @HostListener('document:keydown.escape')
  protected fechar(): void {
    this.envio?.unsubscribe();
    this.fechado.emit();
  }

  protected escolher(): void {
    this.seletor()?.nativeElement.click();
  }

  protected aoSelecionar(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    this.usar(entrada.files?.[0] ?? null);
    entrada.value = '';
  }

  protected aoArrastar(evento: DragEvent, ativo: boolean): void {
    evento.preventDefault();
    this.arrastando.set(ativo);
  }

  protected aoSoltar(evento: DragEvent): void {
    evento.preventDefault();
    this.arrastando.set(false);
    this.usar(evento.dataTransfer?.files?.[0] ?? null);
  }

  protected tirarArquivo(): void {
    this.arquivo.set(null);
    this.erro.set('');
  }

  private usar(arquivo: File | null): void {
    this.erro.set('');
    if (!arquivo) return;
    if (!ehArquivoDeAudio(arquivo)) {
      this.erro.set('Escolha um arquivo de áudio (MP3, M4A, WAV, OGG, AAC, FLAC ou WEBM).');
      return;
    }
    if (arquivo.size > TAMANHO_MAXIMO_AUDIO) {
      this.erro.set(`O arquivo tem ${tamanhoLegivel(arquivo.size)}; o limite é ${this.tamanhoMaximo}.`);
      return;
    }
    this.arquivo.set(arquivo);
  }

  protected enviar(): void {
    const arquivo = this.arquivo();
    if (!arquivo || this.progresso() !== null) return;
    const link = this.link().trim();
    if (link && !ehLinkYoutube(link)) {
      this.erro.set('O link de referência precisa ser de um vídeo do YouTube.');
      return;
    }
    this.erro.set('');
    this.progresso.set(0);
    this.envio = this.acordes
      .analisarUpload(arquivo, link || undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (evento) => {
          if (evento.type === HttpEventType.UploadProgress) {
            this.progresso.set(evento.total ? Math.round((evento.loaded / evento.total) * 100) : 0);
          } else if (evento.type === HttpEventType.Response && evento.body) {
            const analise = evento.body.data;
            this.arquivosLocais.guardar(analise.id, arquivo);
            this.enviado.emit(analise);
          }
        },
        error: (falha: unknown) => {
          this.progresso.set(null);
          this.erro.set(mensagemDeFalhaNoEnvio(falha, this.tamanhoMaximo));
        },
      });
  }
}
