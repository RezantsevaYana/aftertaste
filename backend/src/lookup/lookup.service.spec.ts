import { LookupService, readLookupConfig } from './lookup.service.js';
import type { Fetcher } from './lookup.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function setup(routes: Record<string, unknown>, env: NodeJS.ProcessEnv = { TMDB_API_TOKEN: 'token' }) {
  const calls: { url: URL; headers: Record<string, string> }[] = [];
  const fetcher: Fetcher = async (raw, init) => {
    const url = new URL(raw);
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    const route = Object.keys(routes).find(path => `${url.host}${url.pathname}` === path);
    return route ? json(routes[route]) : json({ message: 'not found' }, 404);
  };
  return { service: new LookupService(readLookupConfig(env), fetcher), calls };
}

describe('LookupService', () => {
  it('finds films in Russian and fills director and genre on pick', async () => {
    const { service, calls } = setup({
      'api.themoviedb.org/3/search/movie': { results: [{ id: 27205, title: 'Начало', original_title: 'Inception', release_date: '2010-07-15' }] },
      'api.themoviedb.org/3/movie/27205': { title: 'Начало', genres: [{ name: 'боевик' }], credits: { crew: [{ id: 525, job: 'Director' }, { id: 1, job: 'Producer' }] } },
      'api.themoviedb.org/3/person/525': { name: 'Christopher Nolan', also_known_as: ['Chris Nolan', 'Кристофер Нолан'] },
    });
    const result = await service.search('film', 'title', 'Начало');
    expect(result).toEqual({ source: 'TMDB', items: [{ label: 'Начало', meta: '2010 · Inception', fill: { title: 'Начало' }, ref: 'tmdb:movie:27205' }] });
    expect(calls[0]!.url.searchParams.get('language')).toBe('ru-RU');
    expect(calls[0]!.headers.Authorization).toBe('Bearer token');
    expect(await service.details('tmdb:movie:27205')).toEqual({ title: 'Начало', genre: 'Боевик', director: 'Кристофер Нолан' });
  });

  it('maps TMDB genres to the form presets and skips ones without a preset', async () => {
    const { service } = setup({
      'api.themoviedb.org/3/tv/1': { name: 'Сериал', genres: [{ name: 'Новости' }, { name: 'Мультфильм' }], created_by: [] },
    });
    expect(await service.details('tmdb:tv:1')).toEqual({ title: 'Сериал', genre: 'Анимация', director: undefined });
  });

  it('caches answers and does nothing without a TMDB key', async () => {
    const { service, calls } = setup({ 'api.themoviedb.org/3/search/tv': { results: [{ id: 1, name: 'Тьма', first_air_date: '2017-12-01' }] } });
    await service.search('series', 'title', 'Тьма');
    await service.search('series', 'title', 'тьма');
    expect(calls).toHaveLength(1);

    const keyless = setup({}, {});
    expect(await keyless.service.search('film', 'title', 'Начало')).toEqual({ items: [], source: null });
    expect(await keyless.service.details('tmdb:movie:1')).toBeNull();
    expect(keyless.calls).toHaveLength(0);
  });

  it('rejects unknown detail refs without calling out', async () => {
    const { service, calls } = setup({});
    expect(await service.details('tmdb:movie:1/../../account')).toBeNull();
    expect(await service.details('https://example.com')).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('turns a failing catalogue into an empty list', async () => {
    const { service } = setup({});
    expect(await service.search('film', 'title', 'Начало')).toEqual({ items: [], source: null });
  });

  it('merges book editions and finds authors', async () => {
    const volume = (title: string, authors: string[]) => ({ volumeInfo: { title, authors } });
    const { service, calls } = setup({
      'www.googleapis.com/books/v1/volumes': { items: [volume('Мастер и Маргарита', ['Михаил Булгаков']), volume('Мастер и Маргарита', ['Михаил Булгаков']), volume('Собачье сердце', ['Михаил Булгаков'])] },
    }, {});
    const titles = await service.search('book', 'title', 'Мастер');
    expect(titles.items.map(item => item.fill)).toEqual([
      { title: 'Мастер и Маргарита', author: 'Михаил Булгаков' },
      { title: 'Собачье сердце', author: 'Михаил Булгаков' },
    ]);
    const authors = await service.search('book', 'author', 'булг');
    expect(authors.items).toEqual([{ label: 'Михаил Булгаков', meta: 'Мастер и Маргарита', fill: { author: 'Михаил Булгаков' } }]);
    expect(calls[1]!.url.searchParams.get('q')).toBe('inauthor:булг');
  });

  it('searches MusicBrainz with an escaped query and a User-Agent', async () => {
    const { service, calls } = setup({
      'musicbrainz.org/ws/2/release-group': { 'release-groups': [{ title: 'Группа крови', 'first-release-date': '1988-01-05', 'artist-credit': [{ name: 'Кино' }] }] },
    }, { PUBLIC_APP_URL: 'https://example.test' });
    const result = await service.search('album', 'title', 'Группа: крови');
    expect(result).toEqual({ source: 'MusicBrainz', items: [{ label: 'Группа крови', meta: 'Кино · 1988', fill: { title: 'Группа крови', artist: 'Кино' } }] });
    expect(calls[0]!.url.searchParams.get('query')).toBe('(Группа\\: крови) AND primarytype:album');
    expect(calls[0]!.headers['User-Agent']).toBe('Aftertaste/1.0 ( https://example.test )');
  });

  it('has no external source for theatre or venues', async () => {
    const { service, calls } = setup({});
    expect(await service.search('film', 'artist', 'Кино')).toEqual({ items: [], source: null });
    expect(calls).toHaveLength(0);
  });
});
