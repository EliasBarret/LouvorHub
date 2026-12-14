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

/** Quem pode usar "Detectar Acordes": todos os perfis, menos o Sonoplasta (mesmo critério do front). */
export const PERFIS_DETECCAO_ACORDES: PerfilMembro[] = [
  PerfilMembro.ADM,
  PerfilMembro.Pastor,
  PerfilMembro.Ministro,
  PerfilMembro.Musico,
  PerfilMembro.Cantor,
];

@Injectable()
export class PerfisDeteccaoAcordesGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const perfil = context.switchToHttp().getRequest<AuthenticatedRequest>()
      .user?.perfil;
    if (!perfil || !PERFIS_DETECCAO_ACORDES.includes(perfil)) {
      throw new ForbiddenException(
        'O perfil Sonoplasta não tem acesso à detecção de acordes.',
      );
    }
    return true;
  }
}
