import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ReadOnlyProfileGuard } from './read-only-profile.guard';

describe('ReadOnlyProfileGuard', () => {
  const guard = new ReadOnlyProfileGuard();
  const context = (perfil: string, method: string): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user: { perfil }, method }),
      }),
    }) as unknown as ExecutionContext;

  it('allows read requests for a sound engineer', () => {
    expect(guard.canActivate(context('Sonoplasta', 'GET'))).toBe(true);
  });

  it('rejects write requests for a sound engineer', () => {
    expect(() => guard.canActivate(context('Sonoplasta', 'POST'))).toThrow(
      ForbiddenException,
    );
  });

  it('does not restrict other profiles from writing', () => {
    expect(guard.canActivate(context('Musico', 'POST'))).toBe(true);
  });
});
