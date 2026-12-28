import { Injectable, Logger } from '@nestjs/common';
import { BOOK_ID, GoogleBooksProvider, bookCoverUrls } from './google-books.js';
import { KINOPOISK_DEFAULT_URL, KinopoiskProvider } from './kinopoisk.js';
import { MBID, MusicBrainzProvider, albumCoverUrls } from './musicbrainz.js';
import { downloadPoster } from './poster.js';
import { TmdbProvider } from './tmdb.js';
import type { Fetcher, LookupDetails, LookupField, LookupFill, LookupItem, LookupResult, LookupType } from './lookup.js';

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CACHE_LIMIT = 1000;
// A poster is ~100–250 KB of base64: keep only the recent ones.
const POSTER_CACHE_LIMIT = 40;

interface Provider { source: string; enabled: boolean }
interface Route { provider: Provider; search: (query: string) => Promise<LookupItem[]> }

export function readLookupConfig(env: NodeJS.ProcessEnv = process.env) {
  const site = env.PUBLIC_APP_URL?.trim();
  return {
    kinopoiskApiKey: env.KINOPOISK_API_KEY?.trim() || undefined,
    // Servers abroad should use https://eu-api.poiskkino.dev (same token and methods).
    kinopoiskApiUrl: (env.KINOPOISK_API_URL?.trim() || KINOPOISK_DEFAULT_URL).replace(/\/+$/, ''),
    tmdbToken: env.TMDB_API_TOKEN?.trim() || undefined,
    tmdbApiKey: env.TMDB_API_KEY?.trim() || undefined,
    googleBooksKey: env.GOOGLE_BOOKS_API_KEY?.trim() || undefined,
    // MusicBrainz wants an app name and a way to reach its author; the public site is enough.
    musicBrainzUserAgent: env.MUSICBRAINZ_USER_AGENT?.trim() || `Aftertaste/1.0${site ? ` ( ${site} )` : ''}`,
    disabled: env.LOOKUP_DISABLED === 'true',
  };
}

/**
 * Suggestions from public catalogues for the entry form. The server talks to them,
 * so keys stay here, answers are cached, and the browser only ever calls our API.
 */
@Injectable()
export class LookupService {
  private readonly logger = new Logger(LookupService.name);
  private readonly cache = new Map<string, { expires: number; value: unknown }>();
  private readonly posters = new Map<string, { expires: number; value: unknown }>();
  private readonly kinopoisk: KinopoiskProvider;
  private readonly tmdb: TmdbProvider;
  private readonly books: GoogleBooksProvider;
  private readonly music: MusicBrainzProvider;
  private readonly disabled: boolean;

  constructor(config = readLookupConfig(), private readonly fetcher: Fetcher = (url, init) => fetch(url, init)) {
    this.kinopoisk = new KinopoiskProvider({ apiKey: config.kinopoiskApiKey, baseUrl: config.kinopoiskApiUrl }, fetcher);
    this.tmdb = new TmdbProvider({ token: config.tmdbToken, apiKey: config.tmdbApiKey }, fetcher);
    this.books = new GoogleBooksProvider(config.googleBooksKey, fetcher);
    this.music = new MusicBrainzProvider(config.musicBrainzUserAgent, fetcher);
    this.disabled = config.disabled;
  }

  async search(type: LookupType, field: LookupField, query: string): Promise<LookupResult> {
    const route = this.route(type, field);
    if (!route || !route.provider.enabled || this.disabled) return { items: [], source: null };
    const key = `search:${type}:${field}:${query.toLocaleLowerCase('ru')}`;
    try {
      const items = await this.cached(key, () => route.search(query));
      return { items, source: items.length ? route.provider.source : null };
    } catch (error) {
      // A catalogue being down only means fewer suggestions: the user can still type.
      this.logger.warn(`${route.provider.source} search failed: ${error instanceof Error ? error.message : String(error)}`);
      return { items: [], source: null };
    }
  }

  async details(ref: string): Promise<LookupFill | null> {
    const details = await this.loadDetails(ref);
    if (!details) return null;
    const { posterUrls: _, ...fill } = details;
    return fill;
  }

  /**
   * The poster or cover of a picked film, series, book or album as a JPEG data URL, ready for the photo field.
   * A separate request, so the director and genre do not wait for the image.
   */
  async poster(ref: string): Promise<string | null> {
    const urls = (await this.loadDetails(ref))?.posterUrls;
    if (!urls?.length) return null;
    try {
      return await this.cached(`poster:${ref}`, () => downloadPoster(this.fetcher, urls), this.posters, POSTER_CACHE_LIMIT);
    } catch (error) {
      this.logger.warn(`Poster download failed: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }

  private async loadDetails(ref: string): Promise<LookupDetails | null> {
    if (this.disabled) return null;
    // Book and album covers have fixed addresses: nothing to ask the catalogue.
    const book = /^gb:(.+)$/.exec(ref)?.[1];
    if (book) return BOOK_ID.test(book) ? { posterUrls: bookCoverUrls(book) } : null;
    const album = /^mb:rg:(.+)$/.exec(ref)?.[1];
    if (album) return MBID.test(album) ? { posterUrls: albumCoverUrls(album) } : null;
    const match = /^(tmdb:(?:movie|tv|person)|kp:movie):(\d{1,10})$/.exec(ref);
    if (!match || this.disabled) return null;
    const [, kind, id] = match as unknown as [string, string, string];
    const provider = kind === 'kp:movie' ? this.kinopoisk : this.tmdb;
    if (!provider.enabled) return null;
    try {
      return await this.cached(`details:${ref}`, () =>
        kind === 'kp:movie' ? this.kinopoisk.details(id) : this.tmdb.details(kind.slice(5) as 'movie' | 'tv' | 'person', id));
    } catch (error) {
      this.logger.warn(`${provider.source} details failed: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }

  private route(type: LookupType, field: LookupField): Route | undefined {
    const { books, music } = this;
    // Films and people: Kinopoisk when its key is set (Russian titles and names), TMDB otherwise.
    const screen = this.kinopoisk.enabled ? this.kinopoisk : this.tmdb;
    if (field === 'title') {
      if (type === 'film') return { provider: screen, search: q => screen.searchTitles('movie', q) };
      if (type === 'series') return { provider: screen, search: q => screen.searchTitles('tv', q) };
      if (type === 'book') return { provider: books, search: q => books.searchTitles(q) };
      if (type === 'song') return { provider: music, search: q => music.searchRecordings(q) };
      if (type === 'album') return { provider: music, search: q => music.searchAlbums(q) };
    }
    if (field === 'director' && (type === 'film' || type === 'series')) return { provider: screen, search: q => screen.searchPeople(q) };
    if (field === 'author' && type === 'book') return { provider: books, search: q => books.searchAuthors(q) };
    if (field === 'artist' && (type === 'song' || type === 'album')) return { provider: music, search: q => music.searchArtists(q) };
    return undefined;
  }

  private async cached<T>(key: string, load: () => Promise<T>, cache = this.cache, limit = CACHE_LIMIT): Promise<T> {
    const now = Date.now();
    const hit = cache.get(key);
    if (hit && hit.expires > now) return hit.value as T;
    const value = await load();
    cache.delete(key);
    cache.set(key, { expires: now + CACHE_TTL_MS, value });
    // Map keeps insertion order: the first key is the oldest.
    if (cache.size > limit) cache.delete(cache.keys().next().value!);
    return value;
  }
}
