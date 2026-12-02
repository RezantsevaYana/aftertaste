import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { AuthRequest } from '../auth/auth.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const user = await this.prisma.user.findUnique({
      where: { id: request.user.id },
      select: { role: true, blockedAt: true },
    });
    if (!user || user.role !== 'admin' || user.blockedAt)
      throw new ForbiddenException(
        'Для этого раздела нужны права администратора',
      );
    return true;
  }
}
