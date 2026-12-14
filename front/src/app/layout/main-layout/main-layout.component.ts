import { Component, DestroyRef, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent } from '../topbar/topbar.component';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { NotificacaoService } from '../../services/notificacao.service';
import { PushNotificationService } from '../../services/push-notification.service';
import { PostNotificationToastComponent } from './post-notification-toast/post-notification-toast.component';
import { PushConviteComponent } from './push-convite/push-convite.component';
import { BottomNavComponent } from '../bottom-nav/bottom-nav.component';

@Component({
  selector: 'app-main-layout',
  imports: [SidebarComponent, TopbarComponent, RouterOutlet, PostNotificationToastComponent, PushConviteComponent, BottomNavComponent],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.scss'
})
export class MainLayoutComponent implements OnInit, OnDestroy {
  sidebarOpen = signal(false);
  /** Rotas com `data.modoFoco` (ex.: player de acordes) ocupam a área toda, sem bottom-nav. */
  modoFoco = signal(false);

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private notificacaoService: NotificacaoService,
    private pushService: PushNotificationService,
  ) {}

  ngOnInit(): void {
    this.atualizarModoFoco();
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.atualizarModoFoco());
    this.notificacaoService.iniciarPolling();
    this.pushService.sincronizar();
  }

  ngOnDestroy(): void {
    this.notificacaoService.pararPolling();
  }

  private atualizarModoFoco(): void {
    let rota: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    let foco = false;
    while (rota) {
      foco ||= rota.data['modoFoco'] === true;
      rota = rota.firstChild;
    }
    this.modoFoco.set(foco);
  }

  toggleSidebar() {
    this.sidebarOpen.update(v => !v);
  }

  closeSidebar() {
    this.sidebarOpen.set(false);
  }
}
