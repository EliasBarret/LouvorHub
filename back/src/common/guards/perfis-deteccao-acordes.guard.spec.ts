import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { PerfisDeteccaoAcordesGuard } from './perfis-deteccao-acordes.guard';

describe('PerfisDeteccaoAcordesGuard', () => {
  const guard = new PerfisDeteccaoAcordesGuard();
  const context = (perfil?: string): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user: perfil ? { perfil } : undefined }),
      }),
    }) as unknown as ExecutionContext;

  it.each(['ADM', 'Pastor', 'Ministro', 'Musico', 'Cantor'])(
    'libera o perfil %s',
    (perfil) => {
      expect(guard.canActivate(context(perfil))).toBe(true);
    },
  );

  it('recusa o Sonoplasta', () => {
    expect(() => guard.canActivate(context('Sonoplasta'))).toThrow(
      ForbiddenException,
    );
  });

  it('recusa requisição sem usuário', () => {
    expect(() => guard.canActivate(context())).toThrow(ForbiddenException);
  });
});
