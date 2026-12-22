import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { profilesOpen } from '../social/social-data.js';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { builtInCategories, isReviewVisibility, normalizeCategoryName, loadBuiltInCategories } from './categories.js';

@Injectable()
export class AccountService {
  constructor(private readonly prisma: PrismaService) {}

  async settings(userId: string) {
    const [user, custom, preferences, counts, builtIns] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { plansVisible: true, searchable: true, onboardingCompleted: true, reviewDefault: true } }),
      this.prisma.customCategory.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.categorySetting.findMany({ where: { userId } }),
      this.prisma.entry.groupBy({ by: ['type', 'customCategoryId'], where: { userId }, _count: { _all: true } }),
      loadBuiltInCategories(this.prisma),
    ]);
    const definitions = [
      ...builtIns.map(category => ({ key: category.key, name: category.name, icon: category.icon, defaultEnabled: category.defaultEnabled, custom: false, customCategoryId: null as string | null })),
      ...custom.map(category => ({ key: `custom:${category.id}`, name: category.name, icon: 'lucide:bookmark', defaultEnabled: true, custom: true, customCategoryId: category.id })),
    ];
    return {
      plansVisible: user.plansVisible,
      searchable: user.searchable,
      onboardingCompleted: user.onboardingCompleted,
      // Demo: what friends see is open to everyone; the interface words its labels by it.
      profilesOpen: profilesOpen(),
      categories: definitions.map(category => {
        const preference = preferences.find(item => item.categoryKey === category.key);
        const count = counts.filter(item => {
          const key = item.type === 'song' || item.type === 'album' ? 'music' : item.type === 'custom' ? `custom:${item.customCategoryId}` : item.type;
          return key === category.key;
        }).reduce((sum, item) => sum + item._count._all, 0);
        return { ...category, enabled: preference?.enabled ?? category.defaultEnabled, reviewVisibility: preference?.reviewVisibility ?? user.reviewDefault, count };
      }),
    };
  }

  private async assertCategory(userId: string, key: string) {
    if (builtInCategories.some(category => category.key === key)) return;
    if (key.startsWith('custom:') && await this.prisma.customCategory.findFirst({ where: { id: key.slice(7), userId } })) return;
    throw new BadRequestException('Категория не найдена');
  }

  async selectCategories(userId: string, body: unknown) {
    const keys = body && typeof body === 'object' ? (body as Record<string, unknown>).keys : undefined;
    const definitions = await loadBuiltInCategories(this.prisma);
    if (!Array.isArray(keys) || !keys.length || keys.length > definitions.length ||
        keys.some(key => typeof key !== 'string' || !definitions.some(category => category.key === key)) ||
        new Set(keys).size !== keys.length) {
      throw new BadRequestException('Выбери хотя бы одну из предложенных категорий');
    }
    const { reviewDefault } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { reviewDefault: true } });
    // One transaction keeps a failed request from leaving a partially changed selection.
    await this.prisma.$transaction(definitions.map(category => this.prisma.categorySetting.upsert({
      where: { userId_categoryKey: { userId, categoryKey: category.key } },
      // A new row keeps the account's review default instead of the column default.
      create: { userId, categoryKey: category.key, enabled: keys.includes(category.key), reviewVisibility: reviewDefault },
      update: { enabled: keys.includes(category.key) },
    })));
    return this.settings(userId);
  }

  async completeOnboarding(userId: string) {
    await this.prisma.user.update({ where: { id: userId }, data: { onboardingCompleted: true } });
    return this.settings(userId);
  }

  async updateCategory(userId: string, categoryKey: string, body: unknown) {
    if (!body || typeof body !== 'object') throw new BadRequestException('Укажи настройки категории');
    const value = body as Record<string, unknown>;
    if (value.enabled !== undefined && typeof value.enabled !== 'boolean' ||
        value.reviewVisibility !== undefined && !isReviewVisibility(value.reviewVisibility) ||
        value.enabled === undefined && value.reviewVisibility === undefined) {
      throw new BadRequestException('Некорректные настройки категории');
    }
    await this.assertCategory(userId, categoryKey);
    const changes = {
      ...(typeof value.enabled === 'boolean' ? { enabled: value.enabled } : {}),
      ...(isReviewVisibility(value.reviewVisibility) ? { reviewVisibility: value.reviewVisibility } : {}),
    };
    const defaults = await loadBuiltInCategories(this.prisma);
    const defaultEnabled = defaults.find(category => category.key === categoryKey)?.defaultEnabled ?? true;
    const { reviewDefault } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { reviewDefault: true } });
    await this.prisma.categorySetting.upsert({
      where: { userId_categoryKey: { userId, categoryKey } },
      create: { userId, categoryKey, enabled: defaultEnabled, reviewVisibility: reviewDefault, ...changes },
      update: changes,
    });
    return this.settings(userId);
  }

  async createCategory(userId: string, body: unknown) {
    if (!body || typeof body !== 'object') throw new BadRequestException('Укажи название категории');
    const { name } = body as Record<string, unknown>;
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 60) throw new BadRequestException('Название должно содержать от 1 до 60 символов');
    const normalizedName = normalizeCategoryName(name);
    if (normalizedName.length > 60 || (await loadBuiltInCategories(this.prisma)).some(category => normalizeCategoryName(category.name) === normalizedName)) {
      throw new ConflictException('Категория с таким названием уже есть');
    }
    try {
      await this.prisma.customCategory.create({ data: { userId, name: name.trim(), normalizedName } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('Категория с таким названием уже есть');
      throw error;
    }
    return this.settings(userId);
  }

  async deleteCategory(userId: string, key: string, body?: unknown) {
    if (!key.startsWith('custom:')) throw new BadRequestException('Стандартные категории нельзя удалить');
    await this.assertCategory(userId, key);
    const options = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    if (options.entries !== undefined && options.entries !== 'move' && options.entries !== 'delete') throw new BadRequestException('Выбери, что сделать с записями');
    if ((options.entries || options.expectedCount !== undefined) && (!Number.isInteger(options.expectedCount) || (options.expectedCount as number) < 0)) throw new BadRequestException('Укажи количество записей');
    try {
      await this.prisma.$transaction(async transaction => {
        const where = { userId, customCategoryId: key.slice(7) };
        const entries = await transaction.entry.count({ where });
        if (options.expectedCount !== undefined && entries !== options.expectedCount) throw new ConflictException('Количество записей изменилось. Обнови категории и подтверди удаление снова.');
        if (entries && !options.entries) throw new ConflictException('В категории есть записи. Выбери перенос или удаление записей.');
        if (options.entries === 'move') {
          const targetKey = options.targetKey;
          if (typeof targetKey !== 'string' || targetKey === key) throw new BadRequestException('Выбери другую активную категорию');
          const builtIn = builtInCategories.find(category => category.key === targetKey);
          const custom = targetKey.startsWith('custom:') ? await transaction.customCategory.findFirst({ where: { id: targetKey.slice(7), userId } }) : null;
          if (!builtIn && !custom) throw new BadRequestException('Категория для переноса не найдена');
          const setting = await transaction.categorySetting.findUnique({ where: { userId_categoryKey: { userId, categoryKey: targetKey } } });
          const defaults = builtIn ? await transaction.builtInCategory.findUnique({ where: { key: targetKey } }) : null;
          if (!(setting?.enabled ?? defaults?.defaultEnabled ?? true)) throw new BadRequestException('Категория для переноса отключена');
          const type = custom ? 'custom' : builtIn!.key === 'music' ? 'song' : builtIn!.key;
          await transaction.entry.updateMany({ where, data: { type, customCategoryId: custom?.id ?? null } });
        } else if (options.entries === 'delete') {
          await transaction.entry.deleteMany({ where });
        }
        await transaction.customCategory.delete({ where: { id: key.slice(7), userId } });
        await transaction.categorySetting.deleteMany({ where: { userId, categoryKey: key } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2003' || error.code === 'P2034') throw new ConflictException('Категория изменилась или содержит записи. Обнови страницу и попробуй снова.');
        if (error.code === 'P2025') throw new BadRequestException('Категория не найдена');
      }
      throw error;
    }
    return this.settings(userId);
  }

  async updatePrivacy(userId: string, body: unknown) {
    const value = body && typeof body === 'object' ? body as Record<string, unknown> : {};
    const plansVisible = value.plansVisible, searchable = value.searchable;
    if ((plansVisible !== undefined && typeof plansVisible !== 'boolean') ||
        (searchable !== undefined && typeof searchable !== 'boolean') ||
        (plansVisible === undefined && searchable === undefined)) {
      throw new BadRequestException('Укажи настройку приватности');
    }
    await this.prisma.user.update({ where: { id: userId }, data: { plansVisible, searchable } });
    return this.settings(userId);
  }
}
