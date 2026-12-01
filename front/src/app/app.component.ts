import { DOCUMENT } from '@angular/common';
import { Component, HostListener, computed, effect, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PwaUpdateBannerComponent } from './layout/pwa-update-banner/pwa-update-banner.component';
import { PwaInstallService } from './services/pwa-install.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, PwaUpdateBannerComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  title = 'RecPlay';
  private readonly document = inject(DOCUMENT);
  private readonly pwa = inject(PwaInstallService);
  private readonly celular = this.pwa.plataforma !== 'desktop'
    && Math.min(screen.width, screen.height) <= 600;
  private readonly paisagem = signal(this.emPaisagem());

  readonly appNoCelular = computed(() => this.celular && this.pwa.emModoApp());
  readonly appNoIphone = computed(() => this.appNoCelular() && this.pwa.plataforma === 'ios');
  readonly pedirOrientacaoVertical = computed(() => this.appNoCelular() && this.paisagem());

  constructor() {
    effect(() => {
      const viewport = this.document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
      if (viewport) {
        viewport.content = this.appNoCelular()
          ? 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no'
          : 'width=device-width, initial-scale=1';
      }
    });
  }

  @HostListener('window:orientationchange')
  @HostListener('window:resize')
  atualizarOrientacao(): void {
    this.paisagem.set(this.emPaisagem());
  }

  @HostListener('document:gesturestart', ['$event'])
  impedirZoomPorGesto(event: Event): void {
    if (this.appNoCelular() && event.cancelable) {
      event.preventDefault();
    }
  }

  private emPaisagem(): boolean {
    const orientacao = (window as Window & { orientation?: number }).orientation;
    if (typeof orientacao === 'number') return Math.abs(orientacao) === 90;
    if (screen.orientation?.type) return screen.orientation.type.startsWith('landscape');
    return window.matchMedia('(orientation: landscape)').matches;
  }
}
