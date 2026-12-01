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
  readonly conviteCopiado = signal(false);
  readonly erroCompartilhamento = signal(false);
  readonly textoConvite =
    '🎶 Instale o RecPlay e acompanhe as escalas da equipe de louvor da Igreja Reviver em Cristo. Tenha repertórios, confirmações e avisos em um só lugar!';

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

  async compartilhar(): Promise<void> {
    this.erroCompartilhamento.set(false);

    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Instale o RecPlay',
          text: this.textoConvite,
          url: this.linkInstalacao,
        });
        return;
      }

      await navigator.clipboard.writeText(`${this.textoConvite}\n${this.linkInstalacao}`);
      this.conviteCopiado.set(true);
      setTimeout(() => this.conviteCopiado.set(false), 3000);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.erroCompartilhamento.set(true);
    }
  }
}
