import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PushNotificationService } from '../../../services/push-notification.service';
import { PwaInstallService } from '../../../services/pwa-install.service';

type EstadoPush = 'ios-instalar' | 'ios-atualizar' | 'indisponivel' | 'bloqueado' | 'ativo' | 'inativo';

@Component({
  selector: 'app-push-notification-card',
  imports: [RouterLink],
  templateUrl: './push-notification-card.component.html',
  styleUrl: './push-notification-card.component.scss',
})
export class PushNotificationCardComponent {
  private readonly push = inject(PushNotificationService);
  private readonly pwaInstall = inject(PwaInstallService);

  readonly processando = signal(false);
  readonly erro = signal('');

  readonly estado = computed<EstadoPush>(() => {
    if (!this.push.suportado) {
      if (this.pwaInstall.plataforma === 'ios') {
        return this.pwaInstall.emModoApp() ? 'ios-atualizar' : 'ios-instalar';
      }
      return 'indisponivel';
    }
    if (this.push.permissao() === 'denied') return 'bloqueado';
    return this.push.inscrito() ? 'ativo' : 'inativo';
  });

  ativar(): Promise<void> {
    return this.executar(() => this.push.ativar());
  }

  desativar(): Promise<void> {
    return this.executar(() => this.push.desativar());
  }

  private async executar(acao: () => Promise<void>): Promise<void> {
    this.processando.set(true);
    this.erro.set('');
    try {
      await acao();
    } catch (error) {
      this.erro.set(error instanceof Error ? error.message : 'Não foi possível concluir a operação.');
    } finally {
      this.processando.set(false);
    }
  }
}
