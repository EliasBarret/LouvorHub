import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { SwPush } from '@angular/service-worker';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../models';

/** Marcado quando o usuário desativa o push neste aparelho, para não reativar automaticamente. */
const PUSH_DESATIVADO_KEY = 'louvorhub_push_desativado';

@Injectable({ providedIn: 'root' })
export class PushNotificationService {
  private readonly swPush = inject(SwPush);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly api = `${environment.apiUrl}/notificacoes/push`;

  /** No iOS, só existe no app instalado na Tela de Início (16.4+). */
  readonly suportado = this.swPush.isEnabled && typeof Notification !== 'undefined' && 'PushManager' in window;
  readonly permissao = signal<NotificationPermission>(this.suportado ? Notification.permission : 'default');
  readonly inscrito = signal(false);

  iniciar(): void {
    if (!this.swPush.isEnabled) return;

    this.swPush.subscription.subscribe((inscricao) => this.inscrito.set(!!inscricao));

    // O service worker já focou (ou abriu) o app; aqui só levamos o usuário à tela da notificação.
    this.swPush.notificationClicks.subscribe(({ notification }) => {
      const url = notification.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) {
        this.router.navigateByUrl(url);
      }
    });
  }

  /** Deve ser chamado a partir de um toque do usuário (exigência do iOS para pedir permissão). */
  async ativar(): Promise<void> {
    if (!this.suportado) {
      throw new Error('Este aparelho não suporta notificações push.');
    }

    const permissao = await Notification.requestPermission();
    this.permissao.set(permissao);
    if (permissao !== 'granted') {
      throw new Error('Permissão negada. Libere as notificações do RecPlay nas configurações do aparelho.');
    }

    localStorage.removeItem(PUSH_DESATIVADO_KEY);
    await this.inscreverERegistrar();
  }

  async desativar(): Promise<void> {
    localStorage.setItem(PUSH_DESATIVADO_KEY, '1');
    const inscricao = await this.inscricaoAtual();
    if (!inscricao) return;

    await this.swPush.unsubscribe();
    await firstValueFrom(
      this.http.delete(`${this.api}/inscricoes`, { body: { endpoint: inscricao.endpoint } }),
    ).catch(() => {});
  }

  /**
   * Garante que o aparelho está inscrito e associado ao usuário logado. Chamado ao entrar na área
   * logada: cobre troca de usuário no mesmo aparelho e inscrições renovadas pelo navegador.
   */
  async sincronizar(): Promise<void> {
    if (!this.suportado || Notification.permission !== 'granted' || localStorage.getItem(PUSH_DESATIVADO_KEY)) {
      return;
    }
    try {
      await this.inscreverERegistrar();
    } catch {
      // Sem push o app continua funcionando com o polling de notificações.
    }
  }

  /** Cancela a inscrição apenas no aparelho; funciona mesmo com a sessão já expirada. */
  cancelarInscricaoLocal(): void {
    if (!this.swPush.isEnabled) return;
    this.swPush.unsubscribe().catch(() => {});
  }

  private async inscreverERegistrar(): Promise<void> {
    let inscricao = await this.inscricaoAtual();
    if (!inscricao) {
      const res = await firstValueFrom(
        this.http.get<ApiResponse<{ chavePublica: string | null }>>(`${this.api}/chave-publica`),
      );
      const chavePublica = res.data?.chavePublica;
      if (!chavePublica) {
        throw new Error('As notificações push ainda não foram configuradas no servidor.');
      }
      try {
        inscricao = await this.swPush.requestSubscription({ serverPublicKey: chavePublica });
      } catch {
        throw new Error('O navegador não permitiu ativar as notificações (em janelas anônimas elas não funcionam).');
      }
    }
    await firstValueFrom(this.http.post(`${this.api}/inscricoes`, inscricao.toJSON()));
  }

  private inscricaoAtual(): Promise<PushSubscription | null> {
    return firstValueFrom(this.swPush.subscription.pipe(take(1)));
  }
}
