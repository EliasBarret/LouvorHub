import { Injectable, signal } from '@angular/core';

export type PlataformaApp = 'ios' | 'android' | 'desktop';

/** Evento disparado por navegadores Chromium quando o app pode ser instalado (não tipado no lib.dom). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

@Injectable({ providedIn: 'root' })
export class PwaInstallService {
  private promptEvent: BeforeInstallPromptEvent | null = null;

  /** O navegador liberou o diálogo nativo de instalação (Android/desktop com Chromium). */
  readonly podeInstalar = signal(false);
  /** A aplicação está rodando como app instalado (fora da aba do navegador). */
  readonly emModoApp = signal(this.detectarModoApp());
  /** O app acabou de ser instalado a partir desta aba. */
  readonly instaladoAgora = signal(false);

  readonly plataforma: PlataformaApp = this.detectarPlataforma();
  /** Navegadores embutidos em outros apps (Instagram, Facebook etc.) não permitem instalar. */
  readonly navegadorInterno = /FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly|Snapchat|LinkedInApp|; wv\)/i.test(navigator.userAgent);
  readonly iosForaDoSafari = this.plataforma === 'ios' && /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//i.test(navigator.userAgent);

  constructor() {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.promptEvent = event as BeforeInstallPromptEvent;
      this.podeInstalar.set(true);
    });

    window.addEventListener('appinstalled', () => {
      this.promptEvent = null;
      this.podeInstalar.set(false);
      this.instaladoAgora.set(true);
    });

    // `addEventListener` em MediaQueryList não existe no Safari antigo; uma exceção aqui impediria o bootstrap.
    window.matchMedia('(display-mode: standalone)').addEventListener?.('change', () => {
      this.emModoApp.set(this.detectarModoApp());
    });
  }

  /** Abre o diálogo nativo de instalação. Retorna true se o usuário aceitou. */
  async instalar(): Promise<boolean> {
    const evento = this.promptEvent;
    if (!evento) return false;

    this.promptEvent = null;
    this.podeInstalar.set(false);
    await evento.prompt();
    const { outcome } = await evento.userChoice;
    return outcome === 'accepted';
  }

  private detectarModoApp(): boolean {
    return window.matchMedia('(display-mode: standalone)').matches
      || window.matchMedia('(display-mode: fullscreen)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  }

  private detectarPlataforma(): PlataformaApp {
    const ua = navigator.userAgent;
    // iPadOS se apresenta como "Macintosh", mas tem tela sensível ao toque.
    const iPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
    if (/iPhone|iPad|iPod/i.test(ua) || iPadOS) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'desktop';
  }
}
