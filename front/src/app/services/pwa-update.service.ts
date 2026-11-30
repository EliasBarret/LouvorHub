import { Injectable, NgZone, inject, signal } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs/operators';

const INTERVALO_VERIFICACAO_MS = 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class PwaUpdateService {
  private readonly swUpdate = inject(SwUpdate);
  private readonly zone = inject(NgZone);

  /** Uma nova versão já foi baixada e passa a valer ao recarregar a página. */
  readonly atualizacaoDisponivel = signal(false);

  iniciar(): void {
    if (!this.swUpdate.isEnabled) return;

    this.swUpdate.versionUpdates
      .pipe(filter((evento): evento is VersionReadyEvent => evento.type === 'VERSION_READY'))
      .subscribe(() => this.atualizacaoDisponivel.set(true));

    // Cache corrompido ou versão removida do servidor: só recarregando o app volta a funcionar.
    this.swUpdate.unrecoverable.subscribe(() => document.location.reload());

    // Apps instalados ficam abertos por dias: verifica ao voltar para o app e periodicamente.
    // Fora da zona do Angular para o intervalo não impedir que a aplicação fique "estável".
    this.zone.runOutsideAngular(() => {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') this.verificar();
      });
      setInterval(() => this.verificar(), INTERVALO_VERIFICACAO_MS);
    });
  }

  atualizar(): void {
    document.location.reload();
  }

  private verificar(): void {
    this.swUpdate.checkForUpdate().catch(() => {});
  }
}
