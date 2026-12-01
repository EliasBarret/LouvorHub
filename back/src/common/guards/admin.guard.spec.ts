import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { AdminGuard } from './admin.guard';

describe('AdminGuard', () => {
  const guard = new AdminGuard();
  const context = (perfil: string): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user: { perfil } }),
      }),
    }) as unknown as ExecutionContext;

  it('allows administrator accounts', () => {
    expect(guard.canActivate(context('ADM'))).toBe(true);
  });

  it('rejects non-administrator accounts', () => {
    expect(() => guard.canActivate(context('Musico'))).toThrow(
      ForbiddenException,
    );
  });
});
