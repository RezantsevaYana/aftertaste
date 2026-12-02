export const builtInCategories = [
  { key: 'book', name: 'Книги', icon: 'lucide:book-open' },
  { key: 'film', name: 'Фильмы', icon: 'lucide:film' },
  { key: 'series', name: 'Сериалы', icon: 'lucide:tv' },
  { key: 'theatre', name: 'Спектакли', icon: 'lucide:drama' },
  { key: 'music', name: 'Музыка', icon: 'lucide:disc-3' },
  { key: 'exhibition', name: 'Выставки и музеи', icon: 'lucide:image' },
  { key: 'concert', name: 'Концерты', icon: 'lucide:ticket' },
  { key: 'podcast', name: 'Подкасты', icon: 'lucide:mic' },
  { key: 'lecture', name: 'Лекции', icon: 'lucide:graduation-cap' },
] as const;

export const isReviewVisibility = (value: unknown): value is 'private' | 'friends' =>
  value === 'private' || value === 'friends';
export const normalizeCategoryName = (name: string) => name.normalize('NFKC').trim().toLocaleLowerCase('ru');

// Editable labels and defaults live in the DB; stable keys above define entry types.
export const loadBuiltInCategories = (prisma: Pick<import('../prisma/prisma.service.js').PrismaService, 'builtInCategory'>) =>
  prisma.builtInCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }] });

export async function defaultCategoryEnabled(prisma: Pick<import('../prisma/prisma.service.js').PrismaService, 'builtInCategory'>, key: string) {
  const category = await prisma.builtInCategory.findUnique({ where: { key }, select: { defaultEnabled: true } });
  return category?.defaultEnabled ?? true;
}
