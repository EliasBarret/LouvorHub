import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';
import { UsuarioService } from '../services/usuario.service';
import { Perfil } from '../models';

/**
 * O perfil guardado no login pode estar desatualizado (ex.: o ADM promoveu o usuário a Pastor
 * depois que ele entrou). Quando o cache nega o acesso, confirma o perfil atual no back e
 * atualiza o cache antes de decidir.
 */
export function perfilGuard(perfisPermitidos: Perfil[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const usuarioService = inject(UsuarioService);
    const router = inject(Router);
    const usuario = auth.getUsuarioLogado();

    if (usuario?.perfil && perfisPermitidos.includes(usuario.perfil)) {
      return true;
    }

    return usuarioService.getUsuarioLogado().pipe(
      map(res => {
        const atual = res.data;
        if (atual) auth.updateUsuarioCache(atual);
        return atual?.perfil && perfisPermitidos.includes(atual.perfil)
          ? true
          : router.createUrlTree(['/inicio']);
      }),
      catchError(() => of(router.createUrlTree(['/inicio']))),
    );
  };
}

export const perfisMusica: Perfil[] = ['ADM', 'Pastor', 'Ministro'];
export const musicaAdminGuard = perfilGuard(perfisMusica);
export const adminGuard = perfilGuard(['ADM']);
export const pastorAdminGuard = perfilGuard(['ADM', 'Pastor']);
export const acessoEdicaoGuard = perfilGuard(['ADM', 'Pastor', 'Ministro', 'Musico', 'Cantor']);
/** Detectar Acordes: todos, menos o Sonoplasta (mesmo critério do back). */
export const perfisDeteccaoAcordes: Perfil[] = ['ADM', 'Pastor', 'Ministro', 'Musico', 'Cantor'];
export const deteccaoAcordesGuard = perfilGuard(perfisDeteccaoAcordes);
