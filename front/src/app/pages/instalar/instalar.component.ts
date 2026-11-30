import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PwaInstallService } from '../../services/pwa-install.service';

@Component({
  selector: 'app-instalar',
  imports: [RouterLink],
  templateUrl: './instalar.component.html',
  styleUrl: './instalar.component.scss',
})
export class InstalarComponent {
  readonly pwa = inject(PwaInstallService);
  readonly linkInstalacao = `${location.origin}/instalar`;
  readonly instalando = signal(false);
  readonly linkCopiado = signal(false);

  async instalar(): Promise<void> {
    this.instalando.set(true);
    try {
      await this.pwa.instalar();
    } finally {
      this.instalando.set(false);
    }
  }

  async copiarLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.linkInstalacao);
      this.linkCopiado.set(true);
      setTimeout(() => this.linkCopiado.set(false), 3000);
    } catch {
      // Sem acesso à área de transferência: o link continua visível na tela para copiar manualmente.
    }
  }
}
