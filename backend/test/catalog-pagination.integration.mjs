// Run after building, with DATABASE_URL pointing to the local test database.
// All fixtures live in one transaction that is always rolled back.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { CatalogService } from '../dist/catalog/catalog.service.js';

const prisma = new PrismaClient();
const rollback = new Error('Rollback catalog fixtures');
try {
  await prisma.$transaction(async tx => {
    const owner = await tx.user.create({ data: { email: `${randomUUID()}@catalog.test`, passwordHash: 'test-only' } });
    const other = await tx.user.create({ data: { email: `${randomUUID()}@catalog.test`, passwordHash: 'test-only' } });
    const custom = await tx.customCategory.create({ data: { userId: owner.id, name: 'Фестивали', normalizedName: 'фестивали' } });
    const foreign = await tx.customCategory.create({ data: { userId: other.id, name: 'Чужое', normalizedName: 'чужое' } });
    const base = { userId: owner.id, type: 'book', status: 'done', rating: 8, review: '', month: '2026-11', date: '2026-11-01', createdAt: new Date('2026-11-01T12:00:00Z') };
    const make = (title, values = {}) => ({ ...base, id: randomUUID(), title, ...values });
    const fixtures = [
      ...Array.from({ length: 55 }, (_, index) => make(`Запись ${index}`)),
      make('Период', { dateStart: '2025-11-20', date: '2027-02-03', month: '2027-02' }),
      make('Старое', { date: null, month: '2024-02' }),
      // «Не помню когда» (2026-12-24): впечатления без месяца — в конце, страницы не теряют их и не дублируют.
      ...Array.from({ length: 30 }, (_, index) => make(`Не помню ${index}`, { month: null, date: null })),
      make('100%_буква'),
      make('100' + String.fromCharCode(92) + 'процентов'),
      make('Песня', { type: 'song' }), make('Альбом', { type: 'album' }),
      make('Свой фестиваль', { type: 'custom', customCategoryId: custom.id }),
      make('Скрытый подкаст', { type: 'podcast' }),
      make('Чужая запись', { userId: other.id }),
      make('План позже', { status: 'plan', rating: null, month: null, date: null, plannedDate: '2027-02-01' }),
      make('План раньше', { status: 'plan', rating: null, month: null, date: null, plannedDate: '2026-12-01' }),
      make('Без даты', { status: 'plan', rating: null, month: null, date: null }),
    ];
    await tx.entry.createMany({ data: fixtures });
    const service = new CatalogService(tx);
    const expected = fixtures.filter(entry => entry.userId === owner.id && entry.status === 'done' && entry.type !== 'podcast');
    const ids = [];
    let cursor;
    do {
      const page = await service.list(owner.id, cursor ? { cursor } : {});
      assert.equal(page.total, expected.length);
      assert.ok(page.entries.length <= 24);
      ids.push(...page.entries.map(entry => entry.id));
      cursor = page.nextCursor;
    } while (cursor);
    assert.equal(new Set(ids).size, expected.length);
    assert.deepEqual(new Set(ids), new Set(expected.map(entry => entry.id)));
    const undated = new Set(expected.filter(entry => entry.month === null).map(entry => entry.id));
    assert.deepEqual(new Set(ids.slice(-undated.size)), undated, 'undated impressions come last');
    assert.equal((await service.list(owner.id, {})).groupCounts[''], undated.size);
    const byRating = [];
    let ratingCursor;
    do {
      const page = await service.list(owner.id, { category: 'book', order: 'rating', ...(ratingCursor ? { cursor: ratingCursor } : {}) });
      byRating.push(...page.entries.map(entry => entry.id));
      ratingCursor = page.nextCursor;
    } while (ratingCursor);
    assert.equal(new Set(byRating).size, byRating.length, 'rating order: no duplicates with undated impressions');
    assert.ok(undated.size && [...undated].every(id => byRating.includes(id)));
    const first = await service.list(owner.id, { q: 'Запись' });
    const last = first.entries.at(-1);
    await tx.entry.delete({ where: { id: last.id } });
    const afterDelete = await service.list(owner.id, { q: 'Запись', cursor: first.nextCursor });
    assert.ok(afterDelete.entries.length > 0, 'deleted cursor must not break pagination');
    assert.ok(afterDelete.entries.every(entry => !first.entries.some(old => old.id === entry.id)));
    for (const filter of [{ year: '2026', month: '01' }, { from: '2026-01-10', to: '2026-01-20' }, { year: '2025', month: '12' }]) {
      const result = await service.list(owner.id, filter);
      assert.deepEqual(result.entries.map(entry => entry.title), ['Период']);
    }
    assert.deepEqual((await service.list(owner.id, { from: '2024-02-28', to: '2024-02-29' })).entries.map(entry => entry.title), ['Старое']);
    assert.deepEqual((await service.list(owner.id, { q: 'пЕрИоД' })).entries.map(entry => entry.title), ['Период']);
    assert.deepEqual((await service.list(owner.id, { q: '%_' })).entries.map(entry => entry.title), ['100%_буква']);
    assert.deepEqual((await service.list(owner.id, { q: String.fromCharCode(92) })).entries.map(entry => entry.title), ['100' + String.fromCharCode(92) + 'процентов']);
    assert.equal((await service.list(owner.id, { category: 'music' })).total, 2);
    assert.equal((await service.list(owner.id, { category: `custom:${custom.id}` })).total, 1);
    assert.equal((await service.list(owner.id, { category: `custom:${foreign.id}` })).total, 0);
    const plans = await service.list(owner.id, { status: 'plan' });
    assert.deepEqual(plans.entries.map(entry => entry.title), ['План раньше', 'План позже', 'Без даты']);
    assert.deepEqual(plans.groupCounts, { dated: 2, undated: 1 });
    const meta = await service.metadata(owner.id, {});
    assert.equal(meta.counts.done, expected.length - 1);
    assert.equal(meta.counts.plan, 3);
    assert.deepEqual(meta.years, ['2027', '2026', '2025', '2024']);
    // Within a month: by viewing day (newest first), month-only entries last, ties by when they were added.
    const at = (minutes) => new Date(Date.UTC(2023, 4, 1, 0, minutes));
    await tx.entry.createMany({ data: [
      make('День 20, добавлен первым', { month: '2023-05', date: '2023-05-20', createdAt: at(1) }),
      make('День 5', { month: '2023-05', date: '2023-05-05', createdAt: at(2) }),
      make('День 20, добавлен вторым', { month: '2023-05', date: '2023-05-20', createdAt: at(3) }),
      make('Без дня', { month: '2023-05', date: null, createdAt: at(4) }),
      make('День 12', { month: '2023-05', date: '2023-05-12', createdAt: at(5) }),
    ] });
    const may = [];
    let mayCursor;
    do {
      const page = await service.list(owner.id, { year: '2023', month: '05', limit: '2', ...(mayCursor ? { cursor: mayCursor } : {}) });
      may.push(...page.entries.map(entry => entry.title));
      mayCursor = page.nextCursor;
    } while (mayCursor);
    assert.deepEqual(may, ['День 20, добавлен вторым', 'День 20, добавлен первым', 'День 12', 'День 5', 'Без дня']);
    // By rating inside one category: months stay, inside a month best first, then by day; pages keep that order.
    await tx.entry.createMany({ data: [
      make('Декабрь 6', { type: 'film', rating: 6, month: '2026-12', date: '2026-12-20' }),
      make('Декабрь 9 раньше', { type: 'film', rating: 9, month: '2026-12', date: '2026-12-02' }),
      make('Декабрь 9 позже', { type: 'film', rating: 9, month: '2026-12', date: '2026-12-15' }),
      make('Декабрь 10 без дня', { type: 'film', rating: 10, month: '2026-12', date: null }),
      make('Ноябрь 7', { type: 'film', rating: 7, month: '2026-11', date: '2026-11-11' }),
    ] });
    const films = [];
    let filmCursor;
    do {
      const page = await service.list(owner.id, { category: 'film', order: 'rating', limit: '2', ...(filmCursor ? { cursor: filmCursor } : {}) });
      films.push(...page.entries.map(entry => entry.title));
      if (!filmCursor) assert.deepEqual(page.groupCounts, { '2026-12': 4, '2026-11': 1 });
      filmCursor = page.nextCursor;
    } while (filmCursor);
    assert.deepEqual(films, ['Декабрь 10 без дня', 'Декабрь 9 позже', 'Декабрь 9 раньше', 'Декабрь 6', 'Ноябрь 7']);
    await assert.rejects(service.list(owner.id, { order: 'rating' }), /сортировка/);
    const remaining = fixtures.find(entry => entry.id !== last.id);
    assert.equal((await service.findOne(owner.id, remaining.id)).title, remaining.title);
    await assert.rejects(service.findOne(other.id, remaining.id), /недоступна/);
    await assert.rejects(service.list(owner.id, { limit: '61' }));
    await assert.rejects(service.list(owner.id, { q: ['array'] }));
    await assert.rejects(service.list(owner.id, { cursor: 'invalid' }));

    assert.deepEqual(await service.randomPlan(owner.id, { category: 'film' }), { entry: null, total: 0 });
    const randomFixtures = [
      make('Случайный фильм А', { type: 'film', status: 'plan', rating: null, month: null, date: null, plannedDate: '2026-12-01', genre: 'Комедия' }),
      make('Случайный фильм Б', { type: 'film', status: 'plan', rating: null, month: null, date: null, plannedDate: '2027-01-01', genre: 'Драма' }),
      make('Чужой случайный фильм', { genre: 'Секретный жанр', userId: other.id, type: 'film', status: 'plan', rating: null, month: null, date: null }),
      make('Случайный подкаст', { type: 'podcast', status: 'plan', rating: null, month: null, date: null }),
      make('Свой случайный фестиваль', { type: 'custom', customCategoryId: custom.id, status: 'plan', rating: null, month: null, date: null }),
      make('Случайная песня', { type: 'song', status: 'plan', rating: null, month: null, date: null }),
      make('Опера в планах', { type: 'theatre', theatreGenre: 'opera', status: 'plan', rating: null, month: null, date: null }),
      make('Спектакль без жанра', { type: 'theatre', status: 'plan', rating: null, month: null, date: null }),
      make('Случайный завершённый фильм', { type: 'film', genre: 'Документальный' }),
      make('Случайный альбом', { type: 'album', status: 'plan', rating: null, month: null, date: null }),
    ];
    await tx.entry.createMany({ data: randomFixtures });
    const choice = await service.randomPlan(owner.id, { category: 'film' });
    assert.equal(choice.total, 2);
    assert.ok(randomFixtures.slice(0, 2).some(entry => entry.id === choice.entry.id));
    const next = await service.randomPlan(owner.id, { category: 'film', excludeId: choice.entry.id, limit: '1' });
    assert.equal(next.total, 2);
    assert.notEqual(next.entry.id, choice.entry.id, 'exclude must not depend on pagination');
    const only = await service.randomPlan(owner.id, { category: 'film', year: '2026' });
    assert.equal(only.total, 1);
    assert.equal(only.entry.title, 'Случайный фильм А');
    assert.equal((await service.randomPlan(owner.id, { category: 'film', year: '2026', excludeId: only.entry.id })).entry.id, only.entry.id);
    assert.equal((await service.randomPlan(owner.id, { category: 'film', q: 'фильм Б' })).entry.title, 'Случайный фильм Б');
    assert.equal((await service.randomPlan(owner.id, { category: 'film', from: '2026-12-01', to: '2026-12-01' })).entry.id, only.entry.id);
    assert.equal((await service.randomPlan(owner.id, { category: `custom:${custom.id}` })).entry.title, 'Свой случайный фестиваль');
    assert.deepEqual(await service.randomPlan(owner.id, { category: `custom:${foreign.id}` }), { entry: null, total: 0 });
    assert.deepEqual(await service.randomPlan(owner.id, { category: 'podcast' }), { entry: null, total: 0 });
    assert.equal((await service.randomPlan(owner.id, { category: 'music' })).total, 2);
    assert.equal((await service.randomPlan(owner.id, { category: 'film', excludeId: "' OR 1=1 --" })).total, 2);
    for (const raw of [{ status: 'done' }, { excludeId: ['array'] }, { excludeId: null }, { excludeId: 'x'.repeat(201) }, { category: ['film'] }, { from: 'broken', to: '2026-01-01' }]) {
      await assert.rejects(service.randomPlan(owner.id, raw));
    }

    const pickerOptions = await service.randomPlanOptions(owner.id);
    const filmOptions = pickerOptions.categories.find(item => item.key === 'film');
    assert.equal(filmOptions.total, 2);
    assert.deepEqual(new Set(filmOptions.genres.map(item => item.value)), new Set(['Комедия', 'Драма']));
    assert.ok(!JSON.stringify(pickerOptions).includes('Секретный жанр'));
    assert.ok(!pickerOptions.categories.some(item => item.key === 'podcast' || item.key === `custom:${foreign.id}`));
    assert.equal((await service.randomPlan(owner.id, { category: 'film', genre: ['комедия', 'ДРАМА'] })).total, 2);
    assert.equal((await service.randomPlan(owner.id, { category: 'film', genre: 'Комедия' })).entry.title, 'Случайный фильм А');
    assert.deepEqual(await service.randomPlan(owner.id, { category: 'film', genre: 'Неизвестный' }), { entry: null, total: 0 });
    assert.deepEqual(await service.randomPlan(owner.id, { category: 'film', genre: "' OR 1=1 --" }), { entry: null, total: 0 });
    assert.equal((await service.randomPlan(owner.id, { category: 'theatre', genre: 'Опера' })).entry.title, 'Опера в планах');
    assert.equal(pickerOptions.categories.find(item => item.key === 'theatre').genres[0].value, 'Опера');
    for (const genre of [null, {}, ['Комедия', 42], Array.from({ length: 31 }, () => 'Драма')]) await assert.rejects(service.randomPlan(owner.id, { genre }));
    await tx.categorySetting.upsert({ where: { userId_categoryKey: { userId: owner.id, categoryKey: 'film' } }, create: { userId: owner.id, categoryKey: 'film', enabled: false }, update: { enabled: false } });
    assert.deepEqual(await service.randomPlan(owner.id, { category: 'film' }), { entry: null, total: 0 });
    assert.ok(!(await service.randomPlanOptions(owner.id)).categories.some(item => item.key === 'film'));
    console.log('PASS: random plans over full filtered set, no immediate repeats, single/empty result, category/music/custom, dates/search, disabled/foreign isolation, parameter validation');
    console.log('PASS: PostgreSQL pagination, viewing-day order within a month, tied cursors, deleted cursor, owner isolation, literal search, date periods, legacy months, categories, plan order, full metadata');
    throw rollback;
  }, { timeout: 30000 });
} catch (error) {
  if (error !== rollback) throw error;
} finally { await prisma.$disconnect(); }
