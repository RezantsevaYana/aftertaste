import { entryCreateData } from './entry-data.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma, type Entry as DatabaseEntry } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { readCompanions, personName, publicUserSelect, type PublicUser } from '../social/social-data.js';
import { parseRandomGenres, randomGenreExpression, randomGenreWhere } from './random-plan-query.js';
import { completeAdvice } from '../social/advice.js';
import { PushService } from '../push/push.service.js';
import { futureDateMessage, isFutureImpression, type Entry } from './entry.js';
import { catalogCursor, catalogWhere, categoryExpression, enabledEntries, parseCatalogQuery, ratingExpression } from './catalog-query.js';

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly push?: PushService,
  ) {}

  async randomPlanOptions(userId: string) {
    const query = parseCatalogQuery({ status: 'plan' });
    const rows = await this.prisma.$queryRaw<{ category: string; genre: string | null; total: bigint }[]>(Prisma.sql`
      SELECT ${categoryExpression} AS category, ${randomGenreExpression} AS genre, count(*) AS total
      FROM "Entry" e WHERE ${catalogWhere(userId, query)} GROUP BY 1, 2 ORDER BY 1, 2
    `);
    const categories: { key: string; total: number; genres: { value: string; count: number }[] }[] = [];
    for (const row of rows) {
      let category = categories.find(item => item.key === row.category);
      if (!category) { category = { key: row.category, total: 0, genres: [] }; categories.push(category); }
      category.total += Number(row.total);
      if (row.genre) {
        const existing = category.genres.find(item => item.value.toLocaleLowerCase('ru') === row.genre!.toLocaleLowerCase('ru'));
        if (existing) existing.count += Number(row.total);
        else category.genres.push({ value: row.genre, count: Number(row.total) });
      }
    }
    return { categories };
  }

  async randomPlan(userId: string, raw: Record<string, unknown>) {
    if (raw.status !== undefined && raw.status !== 'plan') {
      throw new BadRequestException('Случайный выбор доступен только для планов');
    }
    const excludeId = raw.excludeId === undefined ? '' : raw.excludeId;
    if (typeof excludeId !== 'string' || excludeId.length > 200) {
      throw new BadRequestException('Некорректная запись для повторного выбора');
    }
    const query = parseCatalogQuery({ ...raw, status: 'plan' });
    const genres = parseRandomGenres(raw.genre);
    // Choose from the whole filtered set. The previous choice sorts last, but is
    // still returned when it is the only candidate. Only a small preview of eligible titles is returned for the roulette.
    const choices = await this.prisma.$queryRaw<{ id: string; total: bigint }[]>(Prisma.sql`
      SELECT e.id, count(*) OVER () AS total FROM "Entry" e
      WHERE ${catalogWhere(userId, query)} ${randomGenreWhere(genres)}
      ORDER BY CASE WHEN e.id = ${excludeId} THEN 1 ELSE 0 END, random()
      LIMIT 8
    `);
    const choice = choices[0];
    if (!choice) return { entry: null, total: 0 };
    const row = await this.prisma.entry.findFirst({
      where: { id: choice.id, userId, status: 'plan' },
      include: { customCategory: true, sourceUser: { select: publicUserSelect } },
    });
    // A plan may have been removed or completed by another tab since selection.
    if (!row) return { entry: null, total: 0 };
    const preview = await this.prisma.entry.findMany({
      where: { userId, status: 'plan', id: { in: choices.map(item => item.id) } },
      select: { id: true, title: true },
    });
    return { entry: this.toEntry(row), total: Number(choice.total), preview };
  }

  async list(userId: string, raw: Record<string, unknown>) {
    const query = parseCatalogQuery(raw);
    const where = catalogWhere(userId, query);
    const column = query.status === 'plan' ? Prisma.sql`e."plannedDate"` : Prisma.sql`e.month`;
    const direction = query.status === 'plan' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const byRating = query.order === 'rating';
    const group = query.status === 'plan' ? Prisma.sql`CASE WHEN e."plannedDate" IS NULL THEN 'undated' ELSE 'dated' END` : Prisma.sql`COALESCE(e.month, '')`;
    const [page, groups] = await Promise.all([
      // Within a month impressions go by viewing date (newest first, month-only ones last), then by when they were added.
      // By rating: the whole list best first; equal ratings go by month, then by viewing date.
      this.prisma.$queryRaw<{ id: string; rating: number; sort: string | null; day: string | null; createdAt: Date }[]>(Prisma.sql`SELECT e.id, ${ratingExpression} AS rating, ${column} AS sort, e.date AS day, e."createdAt" FROM "Entry" e WHERE ${where} ${catalogCursor(query)} ORDER BY ${byRating ? Prisma.sql`${ratingExpression} DESC,` : Prisma.empty} ${column} ${direction} NULLS LAST, ${query.status === 'done' ? Prisma.sql`e.date DESC NULLS LAST,` : Prisma.empty} e."createdAt" DESC, e.id DESC LIMIT ${query.limit + 1}`),
      this.prisma.$queryRaw<{ key: string; count: bigint }[]>(Prisma.sql`SELECT ${group} AS key, count(*) AS count FROM "Entry" e WHERE ${where} GROUP BY 1`),
    ]);
    const ids = page.slice(0, query.limit);
    const rows = ids.length ? await this.prisma.entry.findMany({ where: { userId, id: { in: ids.map(row => row.id) } }, include: { customCategory: true, sourceUser: { select: publicUserSelect } } }) : [];
    const byId = new Map(rows.map(row => [row.id, row]));
    const last = ids.at(-1);
    return {
      entries: ids.flatMap(item => { const row = byId.get(item.id); return row ? [this.toEntry(row)] : []; }),
      total: groups.reduce((sum, group) => sum + Number(group.count), 0),
      groupCounts: Object.fromEntries(groups.map(group => [group.key, Number(group.count)])),
      nextCursor: page.length > query.limit && last ? Buffer.from(JSON.stringify({ status: query.status, ...(byRating ? { order: 'rating', rating: Number(last.rating) } : {}), sort: last.sort, ...(query.status === 'done' ? { day: last.day } : {}), createdAt: last.createdAt.toISOString(), id: last.id })).toString('base64url') : null,
    };
  }

  async metadata(userId: string, raw: Record<string, unknown>) {
    const { status } = parseCatalogQuery(raw);
    const first = status === 'plan' ? Prisma.sql`e."plannedDate"` : Prisma.sql`COALESCE(e."dateStart", e.date, e.month)`;
    const last = status === 'plan' ? Prisma.sql`e."plannedDate"` : Prisma.sql`COALESCE(e.date, e.month)`;
    const [counts, years, genres, categories] = await Promise.all([
      this.prisma.$queryRaw<{ status: 'done' | 'plan'; count: bigint }[]>(Prisma.sql`SELECT e.status, count(*) AS count FROM "Entry" e WHERE ${enabledEntries(userId)} GROUP BY e.status`),
      this.prisma.$queryRaw<{ year: number }[]>(Prisma.sql`SELECT DISTINCT y.year FROM "Entry" e CROSS JOIN LATERAL generate_series(substring(${first}, 1, 4)::int, substring(${last}, 1, 4)::int) AS y(year) WHERE ${enabledEntries(userId)} AND e.status = CAST(${status} AS "EntryStatus") ORDER BY y.year DESC`),
      this.prisma.$queryRaw<{ type: string; genre: string }[]>(Prisma.sql`SELECT DISTINCT e.type::text AS type, e.genre FROM "Entry" e WHERE e."userId" = ${userId} AND e.genre IS NOT NULL ORDER BY e.type::text, e.genre`),
      // Category filters show how many entries of this section each holds; search and dates do not change it.
      this.prisma.$queryRaw<{ key: string; count: bigint }[]>(Prisma.sql`SELECT ${categoryExpression} AS key, count(*) AS count FROM "Entry" e WHERE ${enabledEntries(userId)} AND e.status = CAST(${status} AS "EntryStatus") GROUP BY 1`),
    ]);
    const genreSuggestions: Record<string, string[]> = {};
    for (const item of genres) if (item.genre) (genreSuggestions[item.type] ??= []).push(item.genre);
    return { counts: { done: Number(counts.find(item => item.status === 'done')?.count ?? 0), plan: Number(counts.find(item => item.status === 'plan')?.count ?? 0) }, years: years.map(item => String(item.year)), genreSuggestions, categories: Object.fromEntries(categories.map(item => [item.key, Number(item.count)])) };
  }

  /** Names the user has already typed (directors, authors, artists, venues), most used first, for form autocomplete. */
  async suggestions(userId: string) {
    const rows = await this.prisma.$queryRaw<{ type: string; field: string; value: string; count: bigint }[]>(Prisma.sql`
      SELECT e.type::text AS type, f.field, btrim(f.value) AS value, count(*) AS count
      FROM "Entry" e
      CROSS JOIN LATERAL (VALUES ('director', e.director), ('author', e.author), ('artist', e.artist), ('venue', e.venue)) AS f(field, value)
      WHERE e."userId" = ${userId} AND f.value IS NOT NULL AND btrim(f.value) <> ''
      GROUP BY 1, 2, 3
      ORDER BY count(*) DESC, max(e."updatedAt") DESC
      LIMIT 2000`);
    return { values: rows.map(row => ({ type: row.type, field: row.field, value: row.value, count: Number(row.count) })) };
  }

  async findOne(userId: string, id: string): Promise<Entry> {
    const row = await this.prisma.entry.findFirst({ where: { userId, id }, include: { customCategory: true, sourceUser: { select: publicUserSelect } } });
    if (!row) throw new NotFoundException('Запись недоступна');
    return this.toEntry(row);
  }

  async findAll(userId: string): Promise<Entry[]> {
    const rows = await this.prisma.entry.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, include: { customCategory: true, sourceUser: { select: publicUserSelect } } });
    return rows.map((row) => this.toEntry(row));
  }

  async create(entry: Entry, userId: string): Promise<Entry> {
    if (isFutureImpression(entry)) throw new BadRequestException(futureDateMessage);
    await this.assertCategory(entry, userId);
    try {
      const row = await this.prisma.entry.create({ data: { ...entryCreateData(entry), userId }, include: { customCategory: true, sourceUser: { select: publicUserSelect } } });
      return this.toEntry(row);
    } catch (error) {
      if (this.isPrismaError(error, 'P2002')) {
        throw new ConflictException('Запись с таким идентификатором уже существует');
      }
      throw error;
    }
  }

  async update(id: string, entry: Entry, userId: string): Promise<Entry> {
    if (isFutureImpression(entry)) await this.assertDateUnchanged(id, entry, userId);
    await this.assertCategory(entry, userId);
    try {
      const row = await this.prisma.entry.update({
        where: { id, userId },
        data: this.toUpdateData(entry),
        include: { customCategory: true, sourceUser: { select: publicUserSelect } },
      });
      // A finished plan answers the advice behind it: the adviser gets a push.
      if (row.status === 'done') this.push?.answered(await completeAdvice(this.prisma, userId, id));
      return this.toEntry(row);
    } catch (error) {
      if (this.isPrismaError(error, 'P2025')) {
        throw new NotFoundException('Запись не найдена');
      }
      throw error;
    }
  }

  async remove(id: string, userId: string): Promise<void> {
    try {
      await this.prisma.entry.delete({ where: { id, userId } });
    } catch (error) {
      if (this.isPrismaError(error, 'P2025')) {
        throw new NotFoundException('Запись не найдена');
      }
      throw error;
    }
  }

  async import(entries: Entry[], userId: string): Promise<Entry[]> {
    if (entries.some((entry) => isFutureImpression(entry))) throw new BadRequestException(futureDateMessage);
    for (const entry of entries) await this.assertCategory(entry, userId);
    const existingCount = await this.prisma.entry.count({ where: { userId } });
    if (existingCount > 0) return this.findAll(userId);

    const uniqueEntries = [...new Map(entries.map((entry) => [entry.id, entry])).values()];
    if (uniqueEntries.length > 0) {
      await this.prisma.entry.createMany({
        data: uniqueEntries.map((entry) => ({ ...entryCreateData(entry), userId })),
      });
    }
    return this.findAll(userId);
  }

  private toUpdateData(entry: Entry): Prisma.EntryUncheckedUpdateInput {
    return {
      type: entry.type,
      title: entry.title,
      status: entry.status ?? 'done',
      plannedDate: entry.plannedDate ?? null,
      rating: entry.rating,
      review: entry.review,
      month: entry.month,
      date: entry.date ?? null,
      dateStart: entry.dateStart ?? null,
      photo: entry.photo ?? null,
      photos: entry.photos ?? [],
      primaryPhotoIndex: entry.primaryPhotoIndex ?? null,
      theatreGenre: entry.theatreGenre ?? null,
      lectureFormat: entry.lectureFormat ?? null,
      venue: entry.venue ?? null,
      artist: entry.artist ?? null,
      author: entry.author ?? null,
      director: entry.director ?? null,
      genre: entry.genre ?? null,
      customCategoryId: entry.type === 'custom' ? entry.customCategoryId ?? null : null,
      reviewVisibility: entry.reviewVisibility === 'friends' || entry.reviewVisibility === 'private' ? entry.reviewVisibility : null,
    };
  }

  private toEntry(row: DatabaseEntry & { customCategory?: { name: string } | null; sourceUser?: PublicUser | null }): Entry {
    return {
      id: row.id,
      companions: readCompanions(row.companions),
      ...(row.sourceKind ? { source: { userId: row.sourceUserId, name: row.sourceUser ? personName(row.sourceUser) : 'Пользователь удалён', kind: row.sourceKind } } : {}),
      ...(row.customCategoryId ? { customCategoryId: row.customCategoryId, customCategoryName: row.customCategory?.name } : {}),
      reviewVisibility: row.reviewVisibility ?? 'inherit',
      type: row.type,
      title: row.title,
      status: row.status,
      ...(row.plannedDate ? { plannedDate: row.plannedDate } : {}),
      rating: row.rating,
      review: row.review,
      month: row.month,
      ...(row.date ? { date: row.date } : {}),
      ...(row.dateStart ? { dateStart: row.dateStart } : {}),
      ...(row.photo ? { photo: row.photo } : {}),
      ...(row.photos.length > 0 ? { photos: row.photos } : {}),
      ...(row.primaryPhotoIndex !== null ? { primaryPhotoIndex: row.primaryPhotoIndex } : {}),
      ...(row.theatreGenre ? { theatreGenre: row.theatreGenre } : {}),
      ...(row.lectureFormat ? { lectureFormat: row.lectureFormat } : {}),
      ...(row.venue ? { venue: row.venue } : {}),
      ...(row.artist ? { artist: row.artist } : {}),
      ...(row.author ? { author: row.author } : {}),
      ...(row.director ? { director: row.director } : {}),
      ...(row.genre ? { genre: row.genre } : {}),
    };
  }

  // Будущая дата могла сохраниться до запрета: видимость такой записи менять можно,
  // а поставить новую будущую дату — нет.
  private async assertDateUnchanged(id: string, entry: Entry, userId: string) {
    const saved = await this.prisma.entry.findFirst({ where: { id, userId }, select: { month: true, date: true } });
    if (!saved) throw new NotFoundException('Запись не найдена');
    if (saved.month !== entry.month || saved.date !== (entry.date ?? null)) throw new BadRequestException(futureDateMessage);
  }

  private async assertCategory(entry: Entry, userId: string) {
    if (entry.type !== 'custom') return;
    const category = await this.prisma.customCategory.findFirst({ where: { id: entry.customCategoryId, userId } });
    if (!category) throw new BadRequestException('Эта категория не принадлежит твоему аккаунту');
  }

  private isPrismaError(error: unknown, code: string): error is Prisma.PrismaClientKnownRequestError {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
  }
}
