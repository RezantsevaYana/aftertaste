import { builtInCategories } from '../src/account/categories.js';

export const categoryFixture = () => ({
  findMany: vi
    .fn()
    .mockResolvedValue(
      builtInCategories.map((category, index) => ({
        ...category,
        defaultEnabled: !['podcast', 'lecture'].includes(category.key),
        sortOrder: index * 10,
        updatedAt: new Date('2026-12-01'),
      })),
    ),
  findUnique: vi
    .fn()
    .mockImplementation(({ where }: { where: { key: string } }) =>
      Promise.resolve({
        defaultEnabled: !['podcast', 'lecture'].includes(where.key),
      }),
    ),
});
