import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent } from '../topbar/topbar.component';
import { RouterOutlet } from '@angular/router';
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

  constructor(
    private notificacaoService: NotificacaoService,
    private pushService: PushNotificationService,
  ) {}

  ngOnInit(): void {
    this.notificacaoService.iniciarPolling();
    this.pushService.sincronizar();
  }

  ngOnDestroy(): void {
    this.notificacaoService.pararPolling();
  }

  toggleSidebar() {
    this.sidebarOpen.update(v => !v);
  }

  closeSidebar() {
    this.sidebarOpen.set(false);
  }
}
