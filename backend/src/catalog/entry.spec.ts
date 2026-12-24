import { describe, expect, it } from 'vitest';
import { isFutureImpression, validateEntry, type Entry } from './entry.js';

const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';

const legacy: Entry = {
  id: 'existing-book', type: 'book', title: 'Книга', rating: 8,
  review: 'Заметка', month: '2026-10',
};
const plan: Entry = {
  ...legacy, status: 'plan', rating: null, month: null,
};

describe('isFutureImpression', () => {
  const now = new Date('2026-12-21T12:00:00Z');
  it.each([
    [{ date: '2026-12-21', month: '2026-12' }, false],
    // В UTC+14 уже 22 декабря.
    [{ date: '2026-12-22', month: '2026-12' }, false],
    [{ date: '2026-12-23', month: '2026-12' }, true],
    [{ month: '2026-12' }, false],
    [{ month: '2027-01' }, true],
    [{ month: null }, false],
    [{ status: 'plan' as const, month: null, plannedDate: '2027-05-01' }, false],
  ])('%j → %s', (patch, expected) => {
    expect(isFutureImpression({ ...legacy, ...patch }, now)).toBe(expected);
  });
});

describe('catalog entry states', () => {
  it('keeps legacy impressions without a status or exact day valid', () => {
    expect(validateEntry(legacy)).toBe(true);
  });
  it('accepts a plan without a rating or planned date', () => {
    expect(validateEntry(plan)).toBe(true);
  });
  it('allows an album plan before its artist is known', () => {
    expect(validateEntry({ ...plan, type: 'album' })).toBe(true);
    expect(validateEntry({ ...legacy, type: 'album' })).toBe(false);
  });
  it.each([
    { rating: 0 }, { rating: 7 }, { month: '2026-10' },
    { date: '2026-10-27' }, { dateStart: '2026-10-01' },
    { plannedDate: '2026-02-30' }, { plannedDate: '2026-13-01' },
    { plannedDate: '1899-12-31' }, { status: 'unknown' },
  ])('rejects inconsistent plan fields: %j', (patch) => {
    expect(validateEntry({ ...plan, ...patch })).toBe(false);
  });
  it('allows a real planned date and keeps it after completion', () => {
    expect(validateEntry({ ...plan, plannedDate: '2026-11-07' })).toBe(true);
    expect(validateEntry({ ...legacy, status: 'done', plannedDate: '2026-11-07', date: '2026-10-27', dateStart: '2026-10-01' })).toBe(true);
  });
  it('accepts an impression without a date when the viewer does not remember it', () => {
    expect(validateEntry({ ...legacy, month: null })).toBe(true);
    expect(validateEntry({ ...legacy, month: null, date: '2026-10-27' })).toBe(false);
    expect(validateEntry({ ...legacy, month: undefined })).toBe(false);
  });
  it.each([{ rating: null }, { rating: 0 }, { month: '2026-13' }, { date: '2026-11-01' }])('requires valid impression fields: %j', (patch) => {
    expect(validateEntry({ ...legacy, ...patch })).toBe(false);
  });
  it('allows a place for an offline lecture only and a format for lectures only', () => {
    const lecture: Entry = { ...legacy, type: 'lecture' };
    expect(validateEntry(lecture)).toBe(true);
    expect(validateEntry({ ...lecture, lectureFormat: 'offline' })).toBe(true);
    expect(validateEntry({ ...lecture, lectureFormat: 'offline', venue: 'Лекторий' })).toBe(true);
    expect(validateEntry({ ...plan, type: 'lecture', lectureFormat: 'online' })).toBe(true);
    expect(validateEntry({ ...lecture, lectureFormat: 'online', venue: 'Лекторий' })).toBe(false);
    expect(validateEntry({ ...lecture, lectureFormat: 'hybrid' })).toBe(false);
    expect(validateEntry({ ...legacy, lectureFormat: 'online' })).toBe(false);
  });
  it.each(['concert', 'exhibition'] as const)('accepts a place for %s', (type) => {
    expect(validateEntry({ ...legacy, type, venue: 'Площадка' })).toBe(true);
    expect(validateEntry({ ...legacy, type, venue: 'а'.repeat(201) })).toBe(false);
  });
  it('preserves photo and primary-photo validation for plans', () => {
    expect(validateEntry({ ...plan, photos: [photo, photo], primaryPhotoIndex: 1 })).toBe(true);
    expect(validateEntry({ ...plan, photos: [photo], primaryPhotoIndex: 1 })).toBe(false);
  });
});

describe('authors and custom genres', () => {
  it('keeps old books without author and genre valid', () => {
    expect(validateEntry(legacy)).toBe(true);
  });
  it('accepts a separate book author and a custom genre for a plan or impression', () => {
    for (const entry of [legacy, plan]) {
      expect(validateEntry({ ...entry, author: 'Урсула Ле Гуин', genre: 'Философская фантастика' })).toBe(true);
    }
  });
  it.each(['book', 'film', 'series', 'album'])('accepts a custom genre for %s', (type) => {
    expect(validateEntry({ ...legacy, type, genre: 'Свой жанр', ...(type === 'album' ? { artist: 'Исполнитель' } : {}) })).toBe(true);
  });
  it.each([
    { author: 42 }, { author: '' }, { author: '   ' }, { author: 'a'.repeat(201) },
    { genre: [] }, { genre: '' }, { genre: '   ' }, { genre: 'a'.repeat(201) },
    { type: 'film', author: 'Автор книги' }, { type: 'theatre', genre: 'Рок' },
    { type: 'exhibition', genre: 'Фантастика' },
  ])('rejects invalid author/genre fields: %j', (patch) => {
    expect(validateEntry({ ...legacy, ...patch })).toBe(false);
  });
});

describe('directors', () => {
  it.each(['film', 'series', 'theatre'])('accepts a director for %s', (type) => {
    expect(validateEntry({ ...legacy, type, director: 'Андрей Тарковский' })).toBe(true);
    expect(validateEntry({ ...plan, type, director: 'Андрей Тарковский' })).toBe(true);
  });
  it.each([
    { type: 'book', director: 'Режиссёр' }, { type: 'album', director: 'Режиссёр' },
    { type: 'exhibition', director: 'Режиссёр' }, { director: 42 },
    { director: '' }, { director: '   ' }, { director: 'a'.repeat(201) },
  ])('rejects invalid director fields: %j', (patch) => {
    expect(validateEntry({ ...legacy, type: 'film', ...patch })).toBe(false);
  });
});

describe('songs and albums', () => {
  it('accepts a song plan without an artist yet', () => {
    expect(validateEntry({ ...plan, type: 'song' })).toBe(true);
  });
  it('requires an artist for a completed song', () => {
    expect(validateEntry({ ...legacy, type: 'song' })).toBe(false);
    expect(validateEntry({ ...legacy, type: 'song', artist: 'Кино', genre: 'Рок' })).toBe(true);
  });
  it('accepts custom musical genres and rejects unrelated metadata', () => {
    expect(validateEntry({ ...plan, type: 'song', genre: 'Свой музыкальный жанр' })).toBe(true);
    expect(validateEntry({ ...plan, type: 'song', author: 'Автор книги' })).toBe(false);
    expect(validateEntry({ ...plan, type: 'song', director: 'Режиссёр' })).toBe(false);
  });
  it('preserves the existing album category', () => {
    expect(validateEntry({ ...legacy, type: 'album', artist: 'Radiohead' })).toBe(true);
  });
});


describe('Entry image limits', () => {
  it('accepts legacy embedded photos and the current list', () => {
    expect(validateEntry({ ...legacy, photo })).toBe(true);
    expect(validateEntry({ ...legacy, photos: [photo], primaryPhotoIndex: 0 })).toBe(true);
  });
  it('rejects a photo exceeding the encoded size limit', () => {
    expect(validateEntry({ ...legacy, photo: 'x'.repeat(3_000_000) })).toBe(false);
  });
  it.each([
    { photo: 'https://example.invalid/track.png' },
    { photos: ['data:text/html;base64,PGgxPk9LPC9oMT4='] },
    { photos: ['not-an-image'] },
    { photos: Array(7).fill(photo) },
  ])('rejects invalid photo data: %j', patch => {
    expect(validateEntry({ ...legacy, ...patch })).toBe(false);
    expect(validateEntry({ ...plan, ...patch })).toBe(false);
  });
});
