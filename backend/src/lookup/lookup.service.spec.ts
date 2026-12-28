import sharp from 'sharp';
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
    expect(calls[1]!.url.searchParams.get('q')).toBe('булг');
    expect((await service.search('book', 'author', 'михаил бул')).items.map(item => item.label)).toEqual(['Михаил Булгаков']);
    expect((await service.search('book', 'author', 'михаил толстой')).items).toEqual([]);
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

  describe('Kinopoisk (ПоискКино API)', () => {
    const kpEnv = { KINOPOISK_API_KEY: 'kp-key', TMDB_API_TOKEN: 'token' };
    const docs = [
      { id: 258687, name: 'Интерстеллар', alternativeName: 'Interstellar', type: 'movie', isSeries: false, year: 2014, genres: [{ name: 'фантастика' }, { name: 'драма' }] },
      { id: 1, name: 'Интерстеллар: Сериал', type: 'tv-series', year: 2020, genres: [] },
    ];

    it('is preferred over TMDB and keeps films apart from series', async () => {
      const { service, calls } = setup({ 'api.poiskkino.dev/v1.5/movie/search': { docs } }, kpEnv);
      const films = await service.search('film', 'title', 'Интерстеллар');
      expect(films).toEqual({ source: 'Кинопоиска', items: [{ label: 'Интерстеллар', meta: '2014 · Interstellar', fill: { title: 'Интерстеллар', genre: 'Фантастика' }, ref: 'kp:movie:258687' }] });
      expect(calls[0]!.headers['X-API-KEY']).toBe('kp-key');
      expect(calls[0]!.url.searchParams.get('query')).toBe('Интерстеллар');
      const series = await service.search('series', 'title', 'Интерстеллар');
      expect(series.items.map(item => item.label)).toEqual(['Интерстеллар: Сериал']);
    });

    it('fills directors from the film card in Russian', async () => {
      const { service } = setup({
        'api.poiskkino.dev/v1.5/movie/258687': {
          name: 'Интерстеллар',
          genres: [{ name: 'мультфильм' }],
          persons: [{ name: 'Мэттью МакКонахи', enProfession: 'actor' }, { name: 'Кристофер Нолан', enProfession: 'director' }],
        },
      }, kpEnv);
      expect(await service.details('kp:movie:258687')).toEqual({ title: 'Интерстеллар', genre: 'Анимация', director: 'Кристофер Нолан' });
    });

    it('puts directors with longer filmographies first, using a second request', async () => {
      const { service, calls } = setup({
        'api.poiskkino.dev/v1.5/person/search': { docs: [
          { id: 1, name: 'Михал Тарковский', birthday: '1946-01-01T00:00:00.000Z' },
          { id: 2, name: 'Якуб Тарковский' },
          { id: 3, name: 'Андрей Тарковский', birthday: '1932-04-04T00:00:00.000Z' },
        ] },
        'api.poiskkino.dev/v1.5/person': { docs: [
          { id: 1, profession: [{ value: 'Актер' }] },
          { id: 2, profession: [{ value: 'Режиссер' }], movies: [{}] },
          { id: 3, profession: [{ value: 'Сценарист' }, { value: 'Режиссер' }], movies: [{}, {}, {}] },
        ] },
      }, kpEnv);
      const people = await service.search('film', 'director', 'Тарковский');
      expect(people.items.map(item => [item.label, item.meta])).toEqual([
        ['Андрей Тарковский', 'режиссёр · род. 1932'],
        ['Якуб Тарковский', 'режиссёр'],
        ['Михал Тарковский', 'актер · род. 1946'],
      ]);
      expect(calls[1]!.url.searchParams.getAll('id')).toEqual(['1', '2', '3']);
    });

    it('keeps search order when professions cannot be loaded', async () => {
      const { service } = setup({ 'api.poiskkino.dev/v1.5/person/search': { docs: [{ id: 1, name: 'Первый' }, { id: 2, name: 'Второй' }] } }, kpEnv);
      expect((await service.search('film', 'director', 'Тест')).items.map(item => item.label)).toEqual(['Первый', 'Второй']);
    });

    it('uses the EU address when configured', async () => {
      const { service, calls } = setup({ 'eu-api.poiskkino.dev/v1.5/movie/search': { docs } }, { ...kpEnv, KINOPOISK_API_URL: 'https://eu-api.poiskkino.dev/' });
      expect((await service.search('film', 'title', 'Интерстеллар')).items).toHaveLength(1);
      expect(calls[0]!.url.host).toBe('eu-api.poiskkino.dev');
    });
  });

  it('has no external source for theatre or venues', async () => {
    const { service, calls } = setup({});
    expect(await service.search('film', 'artist', 'Кино')).toEqual({ items: [], source: null });
    expect(calls).toHaveLength(0);
  });

  describe('posters', () => {
    const png = () => sharp({ create: { width: 2000, height: 3000, channels: 3, background: '#4f1718' } }).png().toBuffer();

    function posterSetup(details: Record<string, unknown>, images: Record<string, Buffer | { redirect: string }>, env: NodeJS.ProcessEnv = { TMDB_API_TOKEN: 'token' }) {
      const calls: string[] = [];
      const fetcher: Fetcher = async raw => {
        calls.push(raw);
        const url = new URL(raw);
        const image = images[raw];
        if (image && 'redirect' in image) return new Response(null, { status: 307, headers: { Location: image.redirect } });
        if (image) return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/png' } });
        const body = details[`${url.host}${url.pathname}`];
        return body ? json(body) : json({}, 404);
      };
      return { service: new LookupService(readLookupConfig(env), fetcher), calls };
    }

    it('downloads a TMDB poster as a resized JPEG and keeps it out of the fill', async () => {
      const { service, calls } = posterSetup(
        { 'api.themoviedb.org/3/movie/1': { title: 'Начало', poster_path: '/poster.png', credits: { crew: [] } } },
        { 'https://image.tmdb.org/t/p/w780/poster.png': await png() },
      );
      expect(await service.details('tmdb:movie:1')).toEqual({ title: 'Начало', genre: undefined, director: undefined });
      const poster = await service.poster('tmdb:movie:1');
      expect(poster).toMatch(/^data:image\/jpeg;base64,/);
      const meta = await sharp(Buffer.from(poster!.split(',')[1]!, 'base64')).metadata();
      expect([meta.width, meta.height]).toEqual([800, 1200]);
      await service.poster('tmdb:movie:1');
      expect(calls).toHaveLength(2);
    });

    it('takes the Kinopoisk poster and refuses hosts outside the catalogue CDNs', async () => {
      const kp = { KINOPOISK_API_KEY: 'kp-key' };
      const ok = posterSetup(
        { 'api.poiskkino.dev/v1.5/movie/7': { name: 'Фильм', poster: { url: 'https://cdnabc.svc.cdn.yandex.net/get-kinopoisk-image/1/x/600x900' } } },
        { 'https://cdnabc.svc.cdn.yandex.net/get-kinopoisk-image/1/x/600x900': await png() }, kp,
      );
      expect(await ok.service.poster('kp:movie:7')).toMatch(/^data:image\/jpeg;base64,/);

      const hostile = posterSetup({ 'api.poiskkino.dev/v1.5/movie/8': { name: 'Фильм', poster: { url: 'https://169.254.169.254/latest' } } }, {}, kp);
      expect(await hostile.service.poster('kp:movie:8')).toBeNull();
      expect(hostile.calls).toHaveLength(1);

      const otherCdnPath = posterSetup({ 'api.poiskkino.dev/v1.5/movie/9': { name: 'Фильм', poster: { url: 'https://cdnabc.svc.cdn.yandex.net/someone-else/9.png' } } }, {}, kp);
      expect(await otherCdnPath.service.poster('kp:movie:9')).toBeNull();
      expect(otherCdnPath.calls).toHaveLength(1);
    });

    it('takes a large book cover and falls back to the small one when Google draws a placeholder strip', async () => {
      const cover = (zoom: number) => `https://books.google.com/books/content?id=abc_DEF-123&printsec=frontcover&img=1&zoom=${zoom}&source=gbs_api`;
      const strip = await sharp({ create: { width: 300, height: 48, channels: 3, background: '#cccccc' } }).png().toBuffer();
      const small = await sharp({ create: { width: 128, height: 200, channels: 3, background: '#4f1718' } }).png().toBuffer();
      const { service, calls } = posterSetup({
        'www.googleapis.com/books/v1/volumes': { items: [
          { id: 'abc_DEF-123', volumeInfo: { title: 'Книга', authors: ['Автор'], imageLinks: { thumbnail: 'http://books.google.com/x' } } },
          { id: 'nocover1234', volumeInfo: { title: 'Без обложки', authors: ['Автор'] } },
        ] },
      }, { [cover(3)]: strip, [cover(1)]: small }, {});
      const found = await service.search('book', 'title', 'Книга');
      expect(found.items.map(item => item.ref)).toEqual(['gb:abc_DEF-123', undefined]);
      expect(await service.details('gb:abc_DEF-123')).toEqual({});
      const poster = await service.poster('gb:abc_DEF-123');
      const meta = await sharp(Buffer.from(poster!.split(',')[1]!, 'base64')).metadata();
      expect([meta.width, meta.height]).toEqual([128, 200]);
      expect(calls.slice(1)).toEqual([cover(3), cover(1)]);
      expect(await service.poster('gb:../../secret')).toBeNull();
    });

    it('follows Cover Art Archive redirects to archive.org, but not to other hosts', async () => {
      const id = 'a467a1b4-cef8-32be-be07-9c2db1d49561';
      const start = `https://coverartarchive.org/release-group/${id}/front-500`;
      const square = await sharp({ create: { width: 500, height: 500, channels: 3, background: '#4f1718' } }).png().toBuffer();
      const { service } = posterSetup({
        'musicbrainz.org/ws/2/recording': { recordings: [{ title: 'Кукушка', 'artist-credit': [{ name: 'Кино' }], releases: [{ 'release-group': { id } }] }] },
      }, {
        [start]: { redirect: 'https://archive.org/download/mbid-1/front.jpg' },
        'https://archive.org/download/mbid-1/front.jpg': { redirect: 'https://dn710709.ca.archive.org/0/items/mbid-1/front.jpg' },
        'https://dn710709.ca.archive.org/0/items/mbid-1/front.jpg': square,
      }, {});
      const songs = await service.search('song', 'title', 'Кукушка');
      expect(songs.items[0]!.ref).toBe(`mb:rg:${id}`);
      expect(await service.poster(`mb:rg:${id}`)).toMatch(/^data:image\/jpeg;base64,/);

      const evil = 'b467a1b4-cef8-32be-be07-9c2db1d49561';
      const hostile = posterSetup({}, { [`https://coverartarchive.org/release-group/${evil}/front-500`]: { redirect: 'http://127.0.0.1:3000/api' } }, {});
      expect(await hostile.service.poster(`mb:rg:${evil}`)).toBeNull();
      expect(hostile.calls).toHaveLength(1);
    });

    it('has no poster for people, unknown refs and broken images', async () => {
      const { service } = posterSetup(
        { 'api.themoviedb.org/3/tv/2': { name: 'Сериал', poster_path: '/broken.png' }, 'api.themoviedb.org/3/person/3': { name: 'Имя' } },
        { 'https://image.tmdb.org/t/p/w780/broken.png': Buffer.from('not an image') },
      );
      expect(await service.poster('tmdb:person:3')).toBeNull();
      expect(await service.poster('https://example.com')).toBeNull();
      expect(await service.poster('tmdb:tv:2')).toBeNull();
    });
  });
});
