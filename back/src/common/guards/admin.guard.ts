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

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (request.user?.perfil !== PerfilMembro.ADM) {
      throw new ForbiddenException(
        'Apenas administradores podem gerenciar usuários.',
      );
    }
    return true;
  }
}
