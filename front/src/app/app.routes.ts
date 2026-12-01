import { Routes } from '@angular/router';
import { MainLayoutComponent } from './layout/main-layout/main-layout.component';
import { LoginComponent } from './pages/login/login.component';
import { VerificarEmailComponent } from './pages/verificar-email/verificar-email.component';
import { HomeComponent } from './pages/home/home.component';
import { RepertoriosComponent } from './pages/repertorios/repertorios.component';
import { RepertorioDetailComponent } from './pages/repertorio-detail/repertorio-detail.component';
import { NotificacoesComponent } from './pages/notificacoes/notificacoes.component';
import { MeuPerfilComponent } from './pages/meu-perfil/meu-perfil.component';
import { CadastroMusicaComponent } from './pages/cadastro-musica/cadastro-musica.component';
import { MusicasComponent } from './pages/musicas/musicas.component';
import { StatusConfirmacoesComponent } from './pages/status-confirmacoes/status-confirmacoes.component';
import { AprovacoesComponent } from './pages/aprovacoes/aprovacoes.component';
import { GestaoIgrejasComponent } from './pages/gestao-igrejas/gestao-igrejas.component';
import { GestaoCultosComponent } from './pages/gestao-cultos/gestao-cultos.component';
import { CalendarioComponent } from './pages/calendario/calendario.component';
import { InstalarComponent } from './pages/instalar/instalar.component';
import { GestaoUsuariosComponent } from './pages/gestao-usuarios/gestao-usuarios.component';
import { authGuard } from './guards/auth.guard';
import { acessoEdicaoGuard, adminGuard, musicaAdminGuard, pastorAdminGuard } from './guards/perfil.guard';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'verificar-email', component: VerificarEmailComponent },
  { path: 'instalar', component: InstalarComponent },
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'inicio', pathMatch: 'full' },
      { path: 'inicio', component: HomeComponent },
      { path: 'escalacoes', component: HomeComponent, data: { somenteEscalacoes: true } },
      { path: 'repertorios', component: RepertoriosComponent },
      {
        path: 'repertorios/novo',
        loadComponent: () => import('./pages/nova-escala/nova-escala.component').then((m) => m.NovaEscalaComponent),
        canActivate: [musicaAdminGuard],
      },
      // Formulário antigo, mantido como plano B enquanto o assistente é adotado (carregado só quando alguém o abre).
      {
        path: 'repertorios/novo-classico',
        loadComponent: () => import('./pages/cadastro-repertorio/cadastro-repertorio.component').then((m) => m.CadastroRepertorioComponent),
        canActivate: [musicaAdminGuard],
      },
      {
        path: 'repertorios/gerar-mes',
        loadComponent: () => import('./pages/gerar-mes/gerar-mes.component').then((m) => m.GerarMesComponent),
        canActivate: [musicaAdminGuard],
      },
      {
        path: 'repertorios/:id/editar',
        loadComponent: () => import('./pages/nova-escala/nova-escala.component').then((m) => m.NovaEscalaComponent),
        canActivate: [musicaAdminGuard],
      },
      {
        path: 'repertorios/:id/editar-classico',
        loadComponent: () => import('./pages/cadastro-repertorio/cadastro-repertorio.component').then((m) => m.CadastroRepertorioComponent),
        canActivate: [musicaAdminGuard],
      },
      { path: 'repertorios/:id', component: RepertorioDetailComponent },
      { path: 'repertorios/:id/confirmacoes', component: StatusConfirmacoesComponent },
      { path: 'musicas', component: MusicasComponent, canActivate: [musicaAdminGuard] },
      { path: 'musicas/nova', component: CadastroMusicaComponent, canActivate: [musicaAdminGuard] },
      { path: 'musicas/:id/editar', component: CadastroMusicaComponent, canActivate: [musicaAdminGuard] },
      { path: 'notificacoes', component: NotificacoesComponent },
      { path: 'aprovacoes', component: AprovacoesComponent, canActivate: [pastorAdminGuard] },
      { path: 'igrejas', component: GestaoIgrejasComponent, canActivate: [adminGuard] },
      { path: 'usuarios', component: GestaoUsuariosComponent, canActivate: [adminGuard] },
      { path: 'cultos', component: GestaoCultosComponent, canActivate: [acessoEdicaoGuard] },
      { path: 'calendario', component: CalendarioComponent },
      { path: 'meu-perfil', component: MeuPerfilComponent },
    ]
  },
  { path: '**', redirectTo: 'login' }
];

