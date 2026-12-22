import { catalogWhere, parseCatalogQuery } from './catalog-query.js';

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
  it('binds search and owner as parameters rather than SQL text', () => {
    const sql = catalogWhere('owner', parseCatalogQuery({ q: "a%' OR 1=1 --" }));
    expect(sql.sql).not.toContain('OR 1=1');
    expect(sql.values).toContain('owner');
    expect(sql.values).toContain("%a\\%' OR 1=1 --%");
  });
});
