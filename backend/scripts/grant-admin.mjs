import { PrismaClient } from '@prisma/client';
const email = (process.argv[2] || '').trim().toLowerCase();
if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error(
    'Укажи email существующего аккаунта: npm run admin:grant -- email',
  );
  process.exit(1);
}
const prisma = new PrismaClient();
try {
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { email },
      select: { id: true, role: true, blockedAt: true },
    });
    if (!user) throw new Error('Сначала зарегистрируй аккаунт в приложении');
    if (user.blockedAt) throw new Error('Сначала разблокируй аккаунт');
    if (user.role === 'admin') return;
    await tx.user.update({ where: { id: user.id }, data: { role: 'admin' } });
    await tx.adminAuditLog.create({
      data: {
        action: 'admin.grant',
        targetType: 'user',
        targetId: user.id,
        before: { role: 'user' },
        after: { role: 'admin' },
      },
    });
  });
  console.log('Доступ администратора готов. Войди своим паролем на /admin.');
} catch (error) {
  console.error(
    error instanceof Error
      ? error.message
      : 'Не удалось назначить администратора',
  );
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
