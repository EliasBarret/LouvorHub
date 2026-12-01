import { Component, computed, inject, signal } from '@angular/core';
import { PushNotificationService } from '../../../services/push-notification.service';
import { PwaInstallService } from '../../../services/pwa-install.service';
import { AuthService } from '../../../services/auth.service';

const CONVITE_DISPENSADO_KEY = 'louvorhub_push_convite_dispensado';
const REEXIBIR_APOS_MS = 14 * 24 * 60 * 60 * 1000;

/** Convite para ativar o push, exibido apenas no app instalado enquanto a permissão não foi decidida. */
@Component({
  selector: 'app-push-convite',
  imports: [],
  templateUrl: './push-convite.component.html',
  styleUrl: './push-convite.component.scss',
})
export class PushConviteComponent {
  private readonly push = inject(PushNotificationService);
  private readonly pwaInstall = inject(PwaInstallService);
  private readonly authService = inject(AuthService);

  private readonly dispensado = signal(this.foiDispensadoRecentemente());
  readonly processando = signal(false);
  readonly erro = signal('');

  readonly visivel = computed(() =>
    this.pwaInstall.emModoApp()
    && this.authService.getUsuarioLogado()?.perfil !== 'Sonoplasta'
    && this.push.suportado
    && this.push.permissao() === 'default'
    && !this.push.inscrito()
    && !this.dispensado(),
  );

  async ativar(): Promise<void> {
    this.processando.set(true);
    this.erro.set('');
    try {
      await this.push.ativar();
    } catch (error) {
      this.erro.set(error instanceof Error ? error.message : 'Não foi possível ativar as notificações.');
    } finally {
      this.processando.set(false);
    }
  }

  dispensar(): void {
    localStorage.setItem(CONVITE_DISPENSADO_KEY, String(Date.now()));
    this.dispensado.set(true);
  }

  private foiDispensadoRecentemente(): boolean {
    const quando = Number(localStorage.getItem(CONVITE_DISPENSADO_KEY));
    return !!quando && Date.now() - quando < REEXIBIR_APOS_MS;
  }
}
