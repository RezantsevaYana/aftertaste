import { deleteUserData } from '../account/delete-user.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  builtInCategories,
  loadBuiltInCategories,
} from '../account/categories.js';
import {
  adminQuery,
  categoryChanges,
  userDeletion, feedbackResolution } from './admin-validation.js';

const userColumns = {
  id: true,
  handle: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  blockedAt: true,
  createdAt: true,
} as const;
const order = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}
  async summary() {
    const [users, entries, plans, blocked, feedback] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.entry.count(),
      this.prisma.entry.count({ where: { status: 'plan' } }),
      this.prisma.user.count({ where: { blockedAt: { not: null } } }),
      // The sidebar counts messages that still need attention.
      this.prisma.feedback.count({ where: { resolvedAt: null } }),
    ]);
    return { users, entries, plans, blocked, feedback };
  }
  async users(raw: Record<string, unknown>) {
    const { q, page, take, skip, text } = adminQuery(raw);
    const state = text('state');
    if (!['', 'active', 'blocked', 'admin'].includes(state))
      throw new BadRequestException('Неизвестный статус пользователя');
    const where: Prisma.UserWhereInput = {
      ...(q
        ? {
            OR: ['email', 'handle', 'firstName', 'lastName'].map((key) => ({
              [key]: { contains: q, mode: 'insensitive' },
            })),
          }
        : {}),
      ...(state === 'blocked'
        ? { blockedAt: { not: null } }
        : state === 'active'
          ? { blockedAt: null }
          : state === 'admin'
            ? { role: 'admin' }
            : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: order,
        select: { ...userColumns, _count: { select: { entries: true } } },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total, page, pageSize: take };
  }
  async setBlocked(actorId: string, id: string, body: unknown) {
    const value = body as Record<string, unknown> | null;
    if (
      !value ||
      typeof value.blocked !== 'boolean' ||
      typeof value.expectedBlocked !== 'boolean' ||
      value.blocked === value.expectedBlocked
    )
      throw new BadRequestException('Укажи новый статус пользователя');
    const blocked = value.blocked;
    const expectedBlocked = value.expectedBlocked;
    if (id === actorId)
      throw new BadRequestException('Нельзя заблокировать свой аккаунт');
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id },
        select: { id: true, role: true },
      });
      if (!target) throw new NotFoundException('Пользователь не найден');
      if (target.role === 'admin')
        throw new BadRequestException(
          'Аккаунты администраторов нельзя блокировать из панели',
        );
      const changed = await tx.user.updateMany({
        where: {
          id,
          role: 'user',
          blockedAt: expectedBlocked ? { not: null } : null,
        },
        data: { blockedAt: blocked ? new Date() : null },
      });
      if (changed.count !== 1)
        throw new ConflictException(
          'Статус изменился. Обнови список и попробуй снова',
        );
      // Revoked sessions cannot become valid again after unblocking.
      await tx.session.deleteMany({ where: { userId: id } });
      await tx.passwordReset.deleteMany({ where: { userId: id } });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: blocked ? 'user.block' : 'user.unblock',
          targetType: 'user',
          targetId: id,
          before: { blocked: expectedBlocked },
          after: { blocked: blocked },
        },
      });
      return tx.user.findUniqueOrThrow({ where: { id }, select: userColumns });
    });
  }
  async deleteUser(actorId: string, id: string, body: unknown) {
    const { confirmEmail } = userDeletion(body);
    if (actorId === id)
      throw new BadRequestException('Нельзя удалить свой аккаунт из админки');
    return this.prisma.$transaction(
      async (tx) => {
        // Lock the account before deleting children: concurrent FK writes must finish first.
        const [target] = await tx.$queryRaw<
          { id: string; email: string; role: string }[]
        >`
        SELECT id, email, role FROM "User" WHERE id = ${id} FOR UPDATE
      `;
        if (!target)
          throw new NotFoundException('Аккаунт уже удалён или не найден');
        if (target.role === 'admin')
          throw new BadRequestException(
            'Аккаунты администраторов нельзя удалить из панели',
          );
        if (target.email.toLowerCase() !== confirmEmail)
          throw new ConflictException(
            'Email не совпадает. Проверь выбранный аккаунт',
          );
        const entriesDeleted = await deleteUserData(tx, id);
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'user.delete',
            targetType: 'user',
            targetId: id,
            after: { reason: 'user_request', entriesDeleted },
          },
        });
        return { deleted: true, entriesDeleted };
      },
      { timeout: 15000 },
    );
  }
  async entries(raw: Record<string, unknown>) {
    const { q, page, take, skip, text } = adminQuery(raw);
    const status = text('status');
    const category = text('category');
    if (
      !['', 'done', 'plan'].includes(status) ||
      (category &&
        !builtInCategories.some((item) => item.key === category) &&
        category !== 'custom')
    )
      throw new BadRequestException('Некорректные фильтры записей');
    const types =
      category === 'music' ? ['song', 'album'] : category ? [category] : [];
    const where: Prisma.EntryWhereInput = {
      ...(status ? { status: status as 'done' | 'plan' } : {}),
      ...(types.length
        ? { type: { in: types as Prisma.EnumContentTypeFilter['in'] } }
        : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { user: { email: { contains: q, mode: 'insensitive' } } },
              { user: { handle: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.entry.findMany({
        where,
        take,
        skip,
        orderBy: order,
        select: {
          id: true,
          title: true,
          type: true,
          status: true,
          rating: true,
          genre: true,
          createdAt: true,
          updatedAt: true,
          user: { select: { id: true, handle: true, email: true } },
          customCategory: { select: { name: true } },
        },
      }),
      this.prisma.entry.count({ where }),
    ]);
    return { items, total, page, pageSize: take };
  }
  async entry(id: string) {
    const entry = await this.prisma.entry.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        type: true,
        status: true,
        rating: true,
        genre: true,
        theatreGenre: true,
        author: true,
        director: true,
        artist: true,
        lectureFormat: true,
        venue: true,
        month: true,
        date: true,
        dateStart: true,
        plannedDate: true,
        createdAt: true,
        updatedAt: true,
        reviewVisibility: true,
        user: {
          select: {
            id: true,
            handle: true,
            email: true,
            blockedAt: true,
            plansVisible: true,
            reviewDefault: true,
          },
        },
        customCategory: { select: { id: true, name: true } },
      },
    });
    if (!entry)
      throw new NotFoundException('Запись не найдена или уже удалена');
    const categoryKey =
      entry.type === 'song' || entry.type === 'album'
        ? 'music'
        : entry.type === 'custom'
          ? `custom:${entry.customCategory?.id}`
          : entry.type;
    const [category, preference] = await Promise.all([
      this.prisma.builtInCategory.findUnique({ where: { key: categoryKey } }),
      entry.user
        ? this.prisma.categorySetting.findUnique({
            where: {
              userId_categoryKey: { userId: entry.user.id, categoryKey },
            },
          })
        : null,
    ]);
    return {
      ...entry,
      categoryName: entry.customCategory?.name ?? category?.name ?? entry.type,
      categoryEnabled: preference?.enabled ?? category?.defaultEnabled ?? true,
      effectiveReviewVisibility:
        entry.reviewVisibility ??
        preference?.reviewVisibility ??
        entry.user?.reviewDefault ??
        'private',
    };
  }
  async categories(raw: Record<string, unknown>) {
    const { q, page, take, skip } = adminQuery(raw);
    const where: Prisma.CustomCategoryWhereInput = q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { user: { handle: { contains: q, mode: 'insensitive' } } },
          ],
        }
      : {};
    const [defaults, custom, customTotal, counts] = await Promise.all([
      loadBuiltInCategories(this.prisma),
      this.prisma.customCategory.findMany({
        where,
        take,
        skip,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          name: true,
          createdAt: true,
          user: { select: { handle: true } },
          _count: { select: { entries: true } },
        },
      }),
      this.prisma.customCategory.count({ where }),
      this.prisma.entry.groupBy({ by: ['type'], _count: { _all: true } }),
    ]);
    return {
      defaults: defaults.map((category) => ({
        ...category,
        count: counts
          .filter((item) =>
            category.key === 'music'
              ? item.type === 'song' || item.type === 'album'
              : item.type === category.key,
          )
          .reduce((sum, item) => sum + item._count._all, 0),
      })),
      custom,
      customTotal,
      page,
      pageSize: take,
    };
  }
  async updateCategory(actorId: string, key: string, body: unknown) {
    const { data, updatedAt } = categoryChanges(body);
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.builtInCategory.findUnique({ where: { key } });
      if (!before) throw new NotFoundException('Категория не найдена');
      const duplicate = await tx.builtInCategory.findFirst({
        where: {
          key: { not: key },
          name: { equals: data.name, mode: 'insensitive' },
        },
      });
      if (duplicate)
        throw new ConflictException('Категория с таким названием уже есть');
      const changed = await tx.builtInCategory.updateMany({
        where: { key, updatedAt },
        data,
      });
      if (changed.count !== 1)
        throw new ConflictException(
          'Категория уже изменилась. Обнови страницу перед сохранением',
        );
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'category.update',
          targetType: 'category',
          targetId: key,
          before: {
            name: before.name,
            icon: before.icon,
            defaultEnabled: before.defaultEnabled,
            sortOrder: before.sortOrder,
          },
          after: data,
        },
      });
      return tx.builtInCategory.findUniqueOrThrow({ where: { key } });
    });
  }
  async feedback(raw: Record<string, unknown>) {
    const { page, take, skip, text } = adminQuery(raw);
    const kind = text('kind');
    const status = text('status');
    if (!['', 'bug', 'idea'].includes(kind))
      throw new BadRequestException('Неизвестный тип сообщения');
    if (!['', 'open', 'resolved'].includes(status))
      throw new BadRequestException('Неизвестный статус сообщения');
    const where: Prisma.FeedbackWhereInput = {
      ...(kind ? { kind: kind as 'bug' | 'idea' } : {}),
      ...(status ? { resolvedAt: status === 'resolved' ? { not: null } : null } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.feedback.findMany({
        where,
        take,
        skip,
        orderBy: order,
        // Screenshots are heavy: the list only counts them.
        select: {
          id: true,
          kind: true,
          text: true,
          createdAt: true,
          resolvedAt: true,
          user: { select: { handle: true, email: true } },
        },
      }),
      this.prisma.feedback.count({ where }),
    ]);
    const counts = items.length
      ? await this.prisma.$queryRaw<{ id: string; count: number }[]>`
        SELECT id, cardinality(photos) AS count FROM "Feedback"
        WHERE id IN (${Prisma.join(items.map((item) => item.id))})
      `
      : [];
    const photoCounts = new Map(counts.map((item) => [item.id, item.count]));
    return {
      items: items.map((item) => ({
        ...item,
        photoCount: photoCounts.get(item.id) ?? 0,
      })),
      total,
      page,
      pageSize: take,
    };
  }
  async feedbackItem(id: string) {
    const item = await this.prisma.feedback.findUnique({
      where: { id },
      include: { user: { select: { handle: true, email: true } } },
    });
    if (!item) throw new NotFoundException('Сообщение не найдено или уже удалено');
    return item;
  }
  async resolveFeedback(actorId: string, id: string, body: unknown) {
    const { resolved } = feedbackResolution(body);
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.feedback.findUnique({ where: { id }, select: { resolvedAt: true } });
      if (!before) throw new NotFoundException('Сообщение не найдено или уже удалено');
      // Repeating the same mark keeps the original time and writes no audit row.
      if (Boolean(before.resolvedAt) === resolved) return { id, resolvedAt: before.resolvedAt };
      const after = await tx.feedback.update({ where: { id }, data: { resolvedAt: resolved ? new Date() : null }, select: { id: true, resolvedAt: true } });
      await tx.adminAuditLog.create({
        data: { actorId, action: resolved ? 'feedback.resolve' : 'feedback.reopen', targetType: 'feedback', targetId: id, before: { resolved: !resolved }, after: { resolved } },
      });
      return after;
    });
  }
  async deleteFeedback(actorId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.feedback.findUnique({ where: { id }, select: { kind: true, resolvedAt: true } });
      if (!item) throw new NotFoundException('Сообщение не найдено или уже удалено');
      await tx.feedback.delete({ where: { id } });
      // The audit keeps only what was deleted, not the user's text or screenshots.
      await tx.adminAuditLog.create({
        data: { actorId, action: 'feedback.delete', targetType: 'feedback', targetId: id, before: { kind: item.kind, resolved: Boolean(item.resolvedAt) } },
      });
      return { ok: true };
    });
  }
  async audit(raw: Record<string, unknown>) {
    const { page, take, skip } = adminQuery(raw);
    const [items, total] = await Promise.all([
      this.prisma.adminAuditLog.findMany({
        take,
        skip,
        orderBy: order,
        include: { actor: { select: { handle: true } } },
      }),
      this.prisma.adminAuditLog.count(),
    ]);
    return { items, total, page, pageSize: take };
  }
}
