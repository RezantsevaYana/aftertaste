import { catalogCursor, catalogWhere, parseCatalogQuery } from './catalog-query.js';

describe('Catalog query validation', () => {
  it('uses bounded pages and accepts literal Cyrillic searches', () => {
    expect(parseCatalogQuery({ q: ' КНИГА ' })).toMatchObject({ q: 'КНИГА', limit: 24, status: 'done' });
  });
  it.each([
    { status: 'private' }, { category: 'unknown' }, { q: ['nested'] }, { q: 'a'.repeat(201) },
    { limit: '0' }, { limit: '61' }, { limit: '-1' }, { limit: '1.5' }, { limit: ['24'] },
    { year: '20261' }, { month: '13' }, { from: '2026-02-30', to: '2026-03-01' },
    { from: '2026-01-01' }, { from: '2026-02-01', to: '2026-01-01' }, { cursor: 'invalid' },
  ])('rejects malformed or unbounded input %j', raw => {
    expect(() => parseCatalogQuery(raw)).toThrow();
  });
  it('a page of impressions continues from the viewing day of the last one', () => {
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const base = { status: 'done', sort: '2026-12', createdAt: '2026-12-01T10:00:00.000Z', id: 'entry' };
    expect(parseCatalogQuery({ cursor: encode({ ...base, day: '2026-12-20' }) }).cursor?.day).toBe('2026-12-20');
    expect(parseCatalogQuery({ cursor: encode({ ...base, day: null }) }).cursor?.day).toBeNull();
    for (const day of [undefined, '2026-13-01', 20]) expect(() => parseCatalogQuery({ cursor: encode({ ...base, day }) })).toThrow();
  });
  it('orders by rating only inside one category of impressions', () => {
    expect(parseCatalogQuery({ category: 'book', order: 'rating' }).order).toBe('rating');
    expect(parseCatalogQuery({}).order).toBe('date');
    for (const raw of [{ order: 'rating' }, { category: 'book', status: 'plan', order: 'rating' }, { category: 'book', order: 'title' }])
      expect(() => parseCatalogQuery(raw)).toThrow();
  });
  it('a rating page continues from the last rating, then by date', () => {
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const base = { status: 'done', sort: '2026-12', day: null, createdAt: '2026-12-01T10:00:00.000Z', id: 'entry' };
    const query = parseCatalogQuery({ category: 'book', order: 'rating', cursor: encode({ ...base, order: 'rating', rating: 8 }) });
    expect(query.cursor?.rating).toBe(8);
    expect(catalogCursor(query).values).toContain(8);
    // The rating comes first: a better one from an older month is already behind the cursor.
    const sql = catalogCursor(query).sql;
    expect(sql.indexOf('COALESCE(e.rating, 0) <')).toBeLessThan(sql.indexOf('e.month <'));
    // A date cursor does not continue a rating list, and the other way round.
    expect(() => parseCatalogQuery({ category: 'book', order: 'rating', cursor: encode(base) })).toThrow();
    expect(() => parseCatalogQuery({ category: 'book', cursor: encode({ ...base, order: 'rating', rating: 8 }) })).toThrow();
    expect(() => parseCatalogQuery({ category: 'book', order: 'rating', cursor: encode({ ...base, order: 'rating', rating: 11 }) })).toThrow();
  });
  it('binds search and owner as parameters rather than SQL text', () => {
    const sql = catalogWhere('owner', parseCatalogQuery({ q: "a%' OR 1=1 --" }));
    expect(sql.sql).not.toContain('OR 1=1');
    expect(sql.values).toContain('owner');
    expect(sql.values).toContain("%a\\%' OR 1=1 --%");
  });
});
