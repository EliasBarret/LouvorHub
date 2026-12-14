import { Component, OnInit, inject, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { MockApiService } from '../../services/mock-api.service';
import { AuthService } from '../../services/auth.service';
import { PwaInstallService } from '../../services/pwa-install.service';
import { PushNotificationService } from '../../services/push-notification.service';
import { Perfil, Usuario } from '../../models';
import { perfisDeteccaoAcordes, perfisMusica } from '../../guards/perfil.guard';

interface NavChild {
  label: string;
  icon: string;
  route: string;
  perfisPermitidos?: Perfil[];
}

interface NavItem {
  label: string;
  icon: string;
  route?: string;
  perfisPermitidos?: Perfil[];
  children?: NavChild[];
  /** Exibido apenas quando o sistema está aberto no navegador (não no app instalado). */
  somenteNavegador?: boolean;
}

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, CommonModule],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss'
})
export class SidebarComponent implements OnInit {
  isOpen = input(false);
  closed = output<void>();

  private readonly allNavItems: NavItem[] = [
    { label: 'Início',       icon: 'home',               route: '/inicio' },
    { label: 'Calendário',   icon: 'calendar_month',     route: '/calendario' },
    { label: 'Repertórios',  icon: 'queue_music',        route: '/repertorios' },
    { label: 'Notificações', icon: 'notifications_none', route: '/notificacoes' },
    { label: 'Aprovações',   icon: 'approval',           route: '/aprovacoes',   perfisPermitidos: ['ADM', 'Pastor'] },
    {
      label: 'Músicas',
      icon: 'library_music',
      perfisPermitidos: perfisMusica,
      children: [
        { label: 'Biblioteca',          icon: 'library_music',      route: '/musicas' },
        { label: 'Adicionar música',    icon: 'add_circle_outline', route: '/musicas/adicionar' },
        { label: 'Criar medley',        icon: 'merge_type',         route: '/musicas/medley/novo' },
        { label: 'Importar planilha',   icon: 'upload_file',        route: '/musicas/importar' },
        { label: 'Curadoria do catálogo', icon: 'verified_user',    route: '/musicas/curadoria', perfisPermitidos: ['ADM'] },
      ],
    },
    { label: 'Detectar Acordes', icon: 'graphic_eq',     route: '/acordes',      perfisPermitidos: perfisDeteccaoAcordes },
    { label: 'Igrejas',      icon: 'church',             route: '/igrejas',      perfisPermitidos: ['ADM'] },
    { label: 'Usuários',     icon: 'manage_accounts',    route: '/usuarios',     perfisPermitidos: ['ADM'] },
    { label: 'Cultos',       icon: 'calendar_today',     route: '/cultos',       perfisPermitidos: ['ADM', 'Pastor', 'Ministro'] },
    { label: 'Instalar app', icon: 'install_mobile',     route: '/instalar',     somenteNavegador: true },
  ];

  private readonly pwaInstall = inject(PwaInstallService);
  private readonly pushService = inject(PushNotificationService);

  usuario: Usuario | null = null;
  expandedGroups = new Set<string>();

  constructor(private api: MockApiService, private authService: AuthService) {}

  ngOnInit(): void {
    this.api.getUsuarioLogado().subscribe(res => {
      this.usuario = res.data;
    });
  }

  get navItems(): NavItem[] {
    return this.allNavItems.filter(item =>
      !(item.somenteNavegador && this.pwaInstall.emModoApp()) && this.permitido(item.perfisPermitidos)
    );
  }

  childrenVisiveis(item: NavItem): NavChild[] {
    return (item.children ?? []).filter(child => this.permitido(child.perfisPermitidos));
  }

  private permitido(perfis?: Perfil[]): boolean {
    return !perfis || (!!this.usuario?.perfil && perfis.includes(this.usuario.perfil));
  }

  toggleGroup(label: string): void {
    if (this.expandedGroups.has(label)) {
      this.expandedGroups.delete(label);
    } else {
      this.expandedGroups.add(label);
    }
  }

  isGroupExpanded(label: string): boolean {
    return this.expandedGroups.has(label);
  }

  get perfilLabel(): string {
    const labels: Record<Perfil, string> = {
      ADM: 'Administrador',
      Pastor: 'Pastor',
      Ministro: 'Ministro de Louvor',
      Sonoplasta: 'Sonoplasta',
      Musico: 'Músico',
      Cantor: 'Cantor(a)',
    };
    return this.usuario?.perfil ? (labels[this.usuario.perfil] ?? this.usuario.funcao) : (this.usuario?.funcao ?? '');
  }

  logout(): void {
    // Saída explícita: este aparelho deixa de receber push do usuário (o back limpa a inscrição no próximo envio).
    this.pushService.cancelarInscricaoLocal();
    this.authService.logout();
  }
}
