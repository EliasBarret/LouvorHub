import { Routes } from '@angular/router';
import { MainLayoutComponent } from './layout/main-layout/main-layout.component';
import { LoginComponent } from './pages/login/login.component';
import { VerificarEmailComponent } from './pages/verificar-email/verificar-email.component';
import { HomeComponent } from './pages/home/home.component';
import { RepertoriosComponent } from './pages/repertorios/repertorios.component';
import { RepertorioDetailComponent } from './pages/repertorio-detail/repertorio-detail.component';
import { NotificacoesComponent } from './pages/notificacoes/notificacoes.component';
import { MeuPerfilComponent } from './pages/meu-perfil/meu-perfil.component';
import { StatusConfirmacoesComponent } from './pages/status-confirmacoes/status-confirmacoes.component';
import { AprovacoesComponent } from './pages/aprovacoes/aprovacoes.component';
import { GestaoIgrejasComponent } from './pages/gestao-igrejas/gestao-igrejas.component';
import { GestaoCultosComponent } from './pages/gestao-cultos/gestao-cultos.component';
import { CalendarioComponent } from './pages/calendario/calendario.component';
import { InstalarComponent } from './pages/instalar/instalar.component';
import { GestaoUsuariosComponent } from './pages/gestao-usuarios/gestao-usuarios.component';
import { authGuard } from './guards/auth.guard';
import { acessoEdicaoGuard, adminGuard, deteccaoAcordesGuard, musicaAdminGuard, pastorAdminGuard } from './guards/perfil.guard';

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
      {
        // Biblioteca de músicas: a casca carrega o estilo compartilhado (ne-*/bm-*) das telas filhas.
        path: 'musicas',
        loadComponent: () => import('./pages/biblioteca/biblioteca.component').then((m) => m.BibliotecaComponent),
        canActivate: [musicaAdminGuard],
        children: [
          { path: '', loadComponent: () => import('./pages/musicas/musicas.component').then((m) => m.MusicasComponent) },
          {
            path: 'adicionar',
            loadComponent: () => import('./pages/adicionar-musica/adicionar-musica.component').then((m) => m.AdicionarMusicaComponent),
          },
          {
            path: 'nova',
            loadComponent: () => import('./pages/cadastro-musica/cadastro-musica.component').then((m) => m.CadastroMusicaComponent),
          },
          {
            path: 'medley/novo',
            loadComponent: () => import('./pages/cadastro-musica/cadastro-musica.component').then((m) => m.CadastroMusicaComponent),
            data: { formato: 'medley' },
          },
          {
            path: 'importar',
            loadComponent: () => import('./pages/importar-musicas/importar-musicas.component').then((m) => m.ImportarMusicasComponent),
          },
          {
            path: 'curadoria',
            loadComponent: () => import('./pages/curadoria-artistas/curadoria-artistas.component').then((m) => m.CuradoriaArtistasComponent),
            canActivate: [adminGuard],
          },
          // Abre o editor de música ou de medley conforme o formato salvo.
          {
            path: ':id/editar',
            loadComponent: () => import('./pages/cadastro-musica/cadastro-musica.component').then((m) => m.CadastroMusicaComponent),
          },
        ],
      },
      {
        path: 'acordes',
        loadComponent: () => import('./pages/detectar-acordes/detectar-acordes.component').then((m) => m.DetectarAcordesComponent),
        canActivate: [deteccaoAcordesGuard],
      },
      {
        // Player de estudo: no celular a tela ocupa tudo (sem bottom-nav).
        path: 'acordes/:id',
        loadComponent: () => import('./pages/detectar-acordes/analise-acordes/analise-acordes.component').then((m) => m.AnaliseAcordesComponent),
        canActivate: [deteccaoAcordesGuard],
        data: { modoFoco: true },
      },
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

