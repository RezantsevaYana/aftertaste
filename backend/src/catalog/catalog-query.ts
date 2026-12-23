import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { builtInCategories } from '../account/categories.js';

export interface CatalogQuery {
  status: 'done' | 'plan';
  category: string;
  q: string;
  year: string;
  month: string;
  from: string;
  to: string;
  limit: number;
  /** rating — impressions of one category: still grouped by month, inside a month best first (2026-12-23). */
  order: 'date' | 'rating';
  /** day — the viewing date of the last impression: within a month impressions go by it.
   *  rating — the last impression's rating when ordered by rating. */
  cursor?: { status: 'done' | 'plan'; order?: 'date' | 'rating'; rating?: number; sort: string | null; day?: string | null; createdAt: string; id: string };
}
const dateValid = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
export function parseCatalogQuery(raw: Record<string, unknown>): CatalogQuery {
  const text = (key: string, fallback = '') => {
    if (raw[key] === undefined) return fallback;
    if (typeof raw[key] !== 'string') throw new BadRequestException('Некорректные фильтры каталога');
    return raw[key] as string;
  };
  const status = text('status', 'done');
  const category = text('category', 'all');
  const q = text('q').trim();
  const year = text('year'), month = text('month'), from = text('from'), to = text('to');
  const limitText = text('limit', '24');
  const order = text('order', 'date');
  // By rating only inside one category of impressions: the whole list stays by date.
  if (!['date', 'rating'].includes(order) || order === 'rating' && (status !== 'done' || category === 'all'))
    throw new BadRequestException('Некорректная сортировка каталога');
  if (!['done', 'plan'].includes(status) || q.length > 200 ||
    !(category === 'all' || builtInCategories.some(item => item.key === category) || /^custom:[a-f0-9-]{36}$/i.test(category)) ||
    year && !/^(19|20)\d{2}$|^2100$/.test(year) || month && !/^(0[1-9]|1[0-2])$/.test(month) ||
    Boolean(from) !== Boolean(to) || from && (!dateValid(from) || !dateValid(to) || from > to) ||
    !/^\d{1,2}$/.test(limitText) || Number(limitText) < 1 || Number(limitText) > 60) throw new BadRequestException('Некорректные фильтры каталога');
  let cursor: CatalogQuery['cursor'];
  const encoded = text('cursor');
  if (encoded) {
    try {
      if (encoded.length > 1000) throw new Error();
      const value = JSON.parse(Buffer.from(encoded, 'base64url').toString()) as NonNullable<CatalogQuery['cursor']>;
      if (!value || value.status !== status || typeof value.id !== 'string' || !value.id || value.id.length > 200 ||
        typeof value.createdAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value.createdAt) || Number.isNaN(Date.parse(value.createdAt)) ||
        !(value.sort === null || typeof value.sort === 'string' && (status === 'plan' ? dateValid(value.sort) : /^\d{4}-(0[1-9]|1[0-2])$/.test(value.sort))) ||
        status === 'done' && !(value.day === null || typeof value.day === 'string' && dateValid(value.day)) ||
        (value.order ?? 'date') !== order ||
        order === 'rating' && !(Number.isInteger(value.rating) && value.rating! >= 0 && value.rating! <= 10)) throw new Error();
      cursor = value;
    } catch { throw new BadRequestException('Некорректная страница каталога'); }
  }
  return { status: status as CatalogQuery['status'], category, q, year, month, from, to, limit: Number(limitText), order: order as CatalogQuery['order'], cursor };
}

export const categoryExpression = Prisma.sql`CASE WHEN e.type::text IN ('song', 'album') THEN 'music' WHEN e.type::text = 'custom' THEN 'custom:' || e."customCategoryId" ELSE e.type::text END`;
export function enabledEntries(userId: string) {
  return Prisma.sql`e."userId" = ${userId} AND COALESCE((SELECT s.enabled FROM "CategorySetting" s WHERE s."userId" = ${userId} AND s."categoryKey" = ${categoryExpression}), (SELECT c."defaultEnabled" FROM "BuiltInCategory" c WHERE c.key = ${categoryExpression}), true)`;
}
export function catalogWhere(userId: string, query: CatalogQuery) {
  const conditions = [enabledEntries(userId), Prisma.sql`e.status = CAST(${query.status} AS "EntryStatus")`];
  if (query.category !== 'all') conditions.push(Prisma.sql`${categoryExpression} = ${query.category}`);
  if (query.q) {
    // Escape wildcard characters: the search is a literal substring.
    const escape = String.fromCharCode(92);
    const needle = '%' + query.q.replaceAll(escape, escape + escape).replaceAll('%', escape + '%').replaceAll('_', escape + '_') + '%';
    conditions.push(Prisma.sql`e.title ILIKE ${needle} ESCAPE ${escape}`);
  }
  if (query.year || query.month || query.from) {
    const first = query.status === 'plan' ? Prisma.sql`e."plannedDate"` : Prisma.sql`COALESCE(e."dateStart", e.date, e.month || '-01')`;
    const last = query.status === 'plan' ? Prisma.sql`e."plannedDate"` : Prisma.sql`COALESCE(e.date, e.month || '-31')`;
    const starts = [first], ends = [last];
    if (query.year) { starts.push(Prisma.sql`${query.year + '-01-01'}::text`); ends.push(Prisma.sql`${query.year + '-12-31'}::text`); }
    if (query.from) { starts.push(Prisma.sql`${query.from}::text`); ends.push(Prisma.sql`${query.to}::text`); }
    const start = Prisma.sql`GREATEST(${Prisma.join(starts)})`;
    const end = Prisma.sql`LEAST(${Prisma.join(ends)})`;
    conditions.push(Prisma.sql`${first} IS NOT NULL AND ${last} IS NOT NULL AND ${start} <= ${end}`);
    if (query.month) {
      const month = Number(query.month);
      conditions.push(Prisma.sql`(substring(${start}, 1, 4)::int * 12 + ${month} + CASE WHEN substring(${start}, 6, 2)::int > ${month} THEN 12 ELSE 0 END) <= (substring(${end}, 1, 4)::int * 12 + substring(${end}, 6, 2)::int)`);
    }
  }
  return Prisma.sql`${Prisma.join(conditions, ' AND ')}`;
}
// A legacy entry without a rating sorts as 0, below every rated one.
export const ratingExpression = Prisma.sql`COALESCE(e.rating, 0)`;
// Rows after the cursor: month (or planned date), then the viewing day, then when added.
// Ordered by rating, the whole list goes by rating first and the month only breaks ties.
export function catalogCursor(query: CatalogQuery) {
  if (!query.cursor) return Prisma.empty;
  const { sort, createdAt, id } = query.cursor;
  const column = query.status === 'plan' ? Prisma.sql`e."plannedDate"` : Prisma.sql`e.month`;
  const tie = Prisma.sql`(e."createdAt" < ${new Date(createdAt)} OR (e."createdAt" = ${new Date(createdAt)} AND e.id < ${id}))`;
  // Impressions of one month go by viewing date, newest first; those without a day come last.
  const day = query.cursor.day ?? null;
  const byDay = query.status === 'plan'
    ? tie
    : day === null
      ? Prisma.sql`(e.date IS NULL AND ${tie})`
      : Prisma.sql`(e.date < ${day} OR e.date IS NULL OR (e.date = ${day} AND ${tie}))`;
  const beyond = query.status === 'plan' ? Prisma.sql`${column} > ${sort}` : Prisma.sql`${column} < ${sort}`;
  const byMonth = sort === null
    ? Prisma.sql`(${column} IS NULL AND ${byDay})`
    : Prisma.sql`(${beyond} OR ${column} IS NULL OR (${column} = ${sort} AND ${byDay}))`;
  if (query.order !== 'rating') return Prisma.sql`AND ${byMonth}`;
  const rating = query.cursor.rating!;
  return Prisma.sql`AND (${ratingExpression} < ${rating} OR (${ratingExpression} = ${rating} AND ${byMonth}))`;
}
