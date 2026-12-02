import type { ExecutionContext } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AdminGuard } from './admin.guard.js';

const context = {
  switchToHttp: () => ({ getRequest: () => ({ user: { id: 'actor' } }) }),
} as ExecutionContext;
describe('Admin role enforcement', () => {
  it('reads current role and blocked state on every request', async () => {
    const findUnique = vi
      .fn()
      .mockResolvedValue({ role: 'admin', blockedAt: null });
    const guard = new AdminGuard({
      user: { findUnique },
    } as unknown as PrismaService);
    expect(await guard.canActivate(context)).toBe(true);
    for (const user of [
      null,
      { role: 'user', blockedAt: null },
      { role: 'admin', blockedAt: new Date() },
    ]) {
      findUnique.mockResolvedValue(user);
      await expect(guard.canActivate(context)).rejects.toThrow(
        'права администратора',
      );
    }
    expect(findUnique).toHaveBeenCalledTimes(4);
  });
});
