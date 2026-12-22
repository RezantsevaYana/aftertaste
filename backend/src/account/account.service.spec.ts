import { categoryFixture } from '../../test/category-fixture.js';
import { AccountService } from './account.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { validateEntry } from '../catalog/entry.js';

const mock = () => ({
  builtInCategory: categoryFixture(),
  user: { findUniqueOrThrow: vi.fn().mockResolvedValue({ plansVisible: false, reviewDefault: 'private' }), update: vi.fn() },
  customCategory: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn().mockResolvedValue(null), create: vi.fn() },
  categorySetting: { findMany: vi.fn().mockResolvedValue([]), upsert: vi.fn() },
  entry: { groupBy: vi.fn().mockResolvedValue([]), create: vi.fn(), update: vi.fn() },
});

describe('Account categories and privacy', () => {
  it('rejects deletion of built-in and foreign categories', async () => {
    const prisma = mock();
    const account = new AccountService(prisma as unknown as PrismaService);
    await expect(account.deleteCategory('owner', 'book')).rejects.toThrow('Стандартные категории нельзя удалить');
    await expect(account.deleteCategory('owner', 'custom:foreign')).rejects.toThrow('Категория не найдена');
  });

  it('deletes only an empty owned category and its preferences', async () => {
    const prisma = mock();
    prisma.customCategory.findFirst.mockResolvedValue({ id: 'mine' } as never);
    const transaction = {
      builtInCategory: categoryFixture(),
      entry: { count: vi.fn().mockResolvedValue(0) },
      customCategory: { delete: vi.fn() },
      categorySetting: { deleteMany: vi.fn() },
    };
    const database = { ...prisma, $transaction: vi.fn(async callback => callback(transaction)) };
    const account = new AccountService(database as unknown as PrismaService);
    await account.deleteCategory('owner', 'custom:mine');
    expect(transaction.customCategory.delete).toHaveBeenCalledWith({ where: { id: 'mine', userId: 'owner' } });
    expect(transaction.categorySetting.deleteMany).toHaveBeenCalledWith({ where: { userId: 'owner', categoryKey: 'custom:mine' } });
    transaction.customCategory.delete.mockClear();
    transaction.entry.count.mockResolvedValue(1);
    await expect(account.deleteCategory('owner', 'custom:mine')).rejects.toThrow('В категории есть записи');
    expect(transaction.customCategory.delete).not.toHaveBeenCalled();
  });

  describe('deleting categories with entries', () => {
    function setup() {
      const prisma = mock();
      prisma.customCategory.findFirst.mockResolvedValue({ id: 'mine' } as never);
      const transaction = {
      builtInCategory: categoryFixture(),
        entry: { count: vi.fn().mockResolvedValue(2), updateMany: vi.fn(), deleteMany: vi.fn() },
        customCategory: { findFirst: vi.fn().mockResolvedValue(null), delete: vi.fn() },
        categorySetting: { findUnique: vi.fn().mockResolvedValue(null), deleteMany: vi.fn() },
      };
      const database = { ...prisma, $transaction: vi.fn(async callback => callback(transaction)) };
      return { account: new AccountService(database as unknown as PrismaService), transaction, database };
    }

    it.each(['book', 'film', 'series', 'theatre', 'music', 'exhibition', 'concert', 'podcast', 'lecture'])('moves to active built-in %s and preserves all other entry data', async targetKey => {
      const { account, transaction } = setup();
      transaction.categorySetting.findUnique.mockResolvedValue({ enabled: true } as never);
      await account.deleteCategory('owner', 'custom:mine', { entries: 'move', targetKey, expectedCount: 2 });
      expect(transaction.entry.updateMany).toHaveBeenCalledWith({
        where: { userId: 'owner', customCategoryId: 'mine' },
        data: { type: targetKey === 'music' ? 'song' : targetKey, customCategoryId: null },
      });
      expect(transaction.entry.deleteMany).not.toHaveBeenCalled();
      expect(transaction.customCategory.delete).toHaveBeenCalledWith({ where: { id: 'mine', userId: 'owner' } });
    });

    it('moves entries only to an owned active custom category', async () => {
      const { account, transaction } = setup();
      transaction.customCategory.findFirst.mockResolvedValue({ id: 'target' } as never);
      await account.deleteCategory('owner', 'custom:mine', { entries: 'move', targetKey: 'custom:target', expectedCount: 2 });
      expect(transaction.customCategory.findFirst).toHaveBeenCalledWith({ where: { id: 'target', userId: 'owner' } });
      expect(transaction.entry.updateMany).toHaveBeenCalledWith({ where: { userId: 'owner', customCategoryId: 'mine' }, data: { type: 'custom', customCategoryId: 'target' } });
    });

    it('deletes entries only after an explicit choice and matching count', async () => {
      const { account, transaction } = setup();
      await account.deleteCategory('owner', 'custom:mine', { entries: 'delete', expectedCount: 2 });
      expect(transaction.entry.deleteMany).toHaveBeenCalledWith({ where: { userId: 'owner', customCategoryId: 'mine' } });
      expect(transaction.entry.updateMany).not.toHaveBeenCalled();
    });

    it.each(['custom:mine', 'custom:foreign', 'missing', 'podcast'])('rejects an unavailable target %s without changing entries', async targetKey => {
      const { account, transaction } = setup();
      await expect(account.deleteCategory('owner', 'custom:mine', { entries: 'move', targetKey, expectedCount: 2 })).rejects.toThrow();
      expect(transaction.entry.updateMany).not.toHaveBeenCalled();
      expect(transaction.entry.deleteMany).not.toHaveBeenCalled();
      expect(transaction.customCategory.delete).not.toHaveBeenCalled();
    });

    it('rejects an explicitly disabled built-in category', async () => {
      const { account, transaction } = setup();
      transaction.categorySetting.findUnique.mockResolvedValue({ enabled: false } as never);
      await expect(account.deleteCategory('owner', 'custom:mine', { entries: 'move', targetKey: 'book', expectedCount: 2 })).rejects.toThrow('отключена');
      expect(transaction.entry.updateMany).not.toHaveBeenCalled();
    });

    it.each([undefined, -1, 0, 1, '2'])('requires a current count before deleting entries (%s)', async expectedCount => {
      const { account, transaction } = setup();
      await expect(account.deleteCategory('owner', 'custom:mine', { entries: 'delete', expectedCount })).rejects.toThrow();
      expect(transaction.entry.deleteMany).not.toHaveBeenCalled();
      expect(transaction.customCategory.delete).not.toHaveBeenCalled();
    });
  });

  it('scopes all settings reads by owner and defaults to private reviews', async () => {
    const prisma = mock();
    prisma.entry.groupBy.mockResolvedValue([{ type: 'book', customCategoryId: null, _count: { _all: 2 } }, { type: 'album', customCategoryId: null, _count: { _all: 1 } }]);
    const account = new AccountService(prisma as unknown as PrismaService);
    const settings = await account.settings('owner');
    expect(prisma.categorySetting.findMany).toHaveBeenCalledWith({ where: { userId: 'owner' } });
    expect(prisma.customCategory.findMany.mock.calls[0]![0].where).toEqual({ userId: 'owner' });
    expect(prisma.entry.groupBy.mock.calls[0]![0].where).toEqual({ userId: 'owner' });
    expect(settings.categories.find(category => category.key === 'book')).toMatchObject({ count: 2, enabled: true, reviewVisibility: 'private' });
    expect(settings.categories.find(category => category.key === 'music')?.count).toBe(1);
    expect(settings.categories.find(category => category.key === 'podcast')?.enabled).toBe(false);
  });

  it('new accounts share reviews by default, and a new category row keeps that default', async () => {
    const prisma = mock();
    prisma.user.findUniqueOrThrow.mockResolvedValue({ plansVisible: true, reviewDefault: 'friends' });
    const account = new AccountService(prisma as unknown as PrismaService);
    const settings = await account.settings('owner');
    expect(settings.categories.find(category => category.key === 'book')?.reviewVisibility).toBe('friends');
    await account.updateCategory('owner', 'book', { enabled: false });
    expect(prisma.categorySetting.upsert.mock.calls[0]![0].create).toMatchObject({ enabled: false, reviewVisibility: 'friends' });
  });

  it('hides a category by preference without deleting or changing entries', async () => {
    const prisma = mock();
    const account = new AccountService(prisma as unknown as PrismaService);
    await account.updateCategory('owner', 'book', { enabled: false, userId: 'someone-else' });
    expect(prisma.categorySetting.upsert.mock.calls[0]![0].where).toEqual({ userId_categoryKey: { userId: 'owner', categoryKey: 'book' } });
    expect(prisma.entry.update).not.toHaveBeenCalled();
  });

  it('rejects foreign custom categories and invalid privacy data', async () => {
    const prisma = mock();
    const account = new AccountService(prisma as unknown as PrismaService);
    await expect(account.updateCategory('owner', 'custom:foreign', { enabled: true })).rejects.toThrow('Категория не найдена');
    await expect(account.updateCategory('owner', 'book', { reviewVisibility: 'public' })).rejects.toThrow();
    await expect(account.updatePrivacy('owner', { plansVisible: 'true' })).rejects.toThrow();
    expect(prisma.categorySetting.upsert).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('validates and normalizes custom names before storing them for the owner', async () => {
    const prisma = mock();
    const account = new AccountService(prisma as unknown as PrismaService);
    for (const name of ['', ' ', 'x'.repeat(61), 'КНИГИ']) await expect(account.createCategory('owner', { name })).rejects.toThrow();
    await account.createCategory('owner', { name: ' Фестивали ' });
    expect(prisma.customCategory.create).toHaveBeenCalledWith({ data: { userId: 'owner', name: 'Фестивали', normalizedName: 'фестивали' } });
  });

  it('requires a custom category id and rejects foreign category assignment before writing an entry', async () => {
    const prisma = mock();
    const catalog = new CatalogService(prisma as unknown as PrismaService);
    const entry = { id: 'entry', type: 'custom' as const, title: 'Festival', status: 'plan' as const, rating: null, month: null, review: '' };
    expect(validateEntry(entry)).toBe(false);
    await expect(catalog.create({ ...entry, customCategoryId: '00000000-0000-0000-0000-000000000000' }, 'owner')).rejects.toThrow('не принадлежит');
    expect(prisma.entry.create).not.toHaveBeenCalled();
  });
});
