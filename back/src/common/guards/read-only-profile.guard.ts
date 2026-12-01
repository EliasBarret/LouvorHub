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
export class ReadOnlyProfileGuard implements CanActivate {
  private readonly readOnlyMethods = new Set([
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
  ]);

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (
      request.user?.perfil === PerfilMembro.Sonoplasta &&
      this.readOnlyMethods.has(request.method.toUpperCase())
    ) {
      throw new ForbiddenException(
        'O perfil Sonoplasta tem acesso somente para visualização.',
      );
    }
    return true;
  }
}
