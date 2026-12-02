import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PerfilMembro } from '@prisma/client';
import { Request } from 'express';

interface AuthenticatedRequest extends Request {
  user?: { perfil?: PerfilMembro };
}

/** Quem cuida da biblioteca de músicas: ADM, Pastor e Ministro (mesmo critério do front). */
export const PERFIS_MUSICA: PerfilMembro[] = [
  PerfilMembro.ADM,
  PerfilMembro.Pastor,
  PerfilMembro.Ministro,
];

@Injectable()
export class PerfisMusicaGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const perfil = context.switchToHttp().getRequest<AuthenticatedRequest>()
      .user?.perfil;
    if (!perfil || !PERFIS_MUSICA.includes(perfil)) {
      throw new ForbiddenException(
        'Apenas Administrador, Pastor ou Ministro podem gerenciar a biblioteca de músicas.',
      );
    }
    return true;
  }
}
