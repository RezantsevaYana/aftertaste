import { MAX_ITEMS, clean, dedupe, fetchJson, joinMeta, pickGenre, type Fetcher, type LookupDetails, type LookupItem } from './lookup.js';

export const KINOPOISK_DEFAULT_URL = 'https://api.poiskkino.dev';

/**
 * ПоискКино API (бывший kinopoisk.dev): data from Kinopoisk with Russian titles and names.
 * Search gives title, year and genres; the director comes from the film card, asked on pick.
 */
export class KinopoiskProvider {
  readonly source = 'Кинопоиска';

  constructor(
    private readonly credentials: { apiKey?: string; baseUrl: string },
    private readonly fetcher: Fetcher,
  ) {}

  get enabled() {
    return Boolean(this.credentials.apiKey);
  }

  async searchTitles(kind: 'movie' | 'tv', query: string): Promise<LookupItem[]> {
    const data = await this.get<{ docs?: KpMovie[] }>('/v1.5/movie/search', { query, limit: '20' });
    const wantSeries = kind === 'tv';
    return (data.docs ?? [])
      // Search mixes films and series: keep the kind the form asks for. Unknown kind stays.
      .filter(movie => {
        const isSeries = movie.isSeries ?? (movie.type ? seriesTypes.has(movie.type) : undefined);
        return isSeries === undefined || isSeries === wantSeries;
      })
      .flatMap(movie => {
        const title = clean(movie.name) ?? clean(movie.alternativeName) ?? clean(movie.enName);
        if (!title) return [];
        const original = clean(movie.alternativeName) ?? clean(movie.enName);
        return [{
          label: title,
          meta: joinMeta(movie.year ? String(movie.year) : undefined, original && original !== title ? original : undefined),
          fill: { title, genre: pickGenre(movie.genres ?? []) },
          ref: `kp:movie:${movie.id}`,
        }];
      })
      .slice(0, MAX_ITEMS);
  }

  async searchPeople(query: string): Promise<LookupItem[]> {
    const found = (await this.get<{ docs?: KpPerson[] }>('/v1.5/person/search', { query, limit: '50' })).docs ?? [];
    // Search ranks by spelling only and leaves out professions: Andrei Tarkovsky came 11th, Balabanov 21st.
    // A second request brings professions and filmographies: directors with more films go first
    // (countAwards would be better, but it is often empty — null for Aleksei Balabanov).
    const extra = await this.peopleExtra(found.map(person => person.id)).catch(() => new Map<number, KpPerson>());
    const people = found
      .map((person, index) => ({ ...person, ...extra.get(person.id), index }))
      .filter(person => clean(person.name) ?? clean(person.enName));
    const isDirector = (person: KpPerson) => (person.profession ?? []).some(item => /режисс/i.test(item.value ?? ''));
    const films = (person: KpPerson) => (isDirector(person) ? person.movies?.length ?? 0 : 0);
    people.sort((a, b) => Number(isDirector(b)) - Number(isDirector(a)) || films(b) - films(a) || a.index - b.index);
    return dedupe(people.map(person => {
      const name = (clean(person.name) ?? clean(person.enName))!;
      const role = isDirector(person) ? 'режиссёр' : clean(person.profession?.[0]?.value)?.toLocaleLowerCase('ru');
      const born = typeof person.birthday === 'string' && /^\d{4}/.test(person.birthday) ? `род. ${person.birthday.slice(0, 4)}` : undefined;
      return { label: name, meta: joinMeta(role, born), fill: { director: name } };
    })).slice(0, MAX_ITEMS);
  }

  private async peopleExtra(ids: number[]) {
    if (!ids.length) return new Map<number, KpPerson>();
    const params = new URLSearchParams({ limit: String(ids.length) });
    for (const id of ids) params.append('id', String(id));
    for (const field of ['id', 'profession', 'movies', 'birthday']) params.append('selectFields', field);
    const data = await fetchJson<{ docs?: KpPerson[] }>(this.fetcher, `${this.credentials.baseUrl}/v1.5/person?${params}`, { 'X-API-KEY': this.credentials.apiKey ?? '' });
    return new Map((data.docs ?? []).map(person => [person.id, person]));
  }

  async details(id: string): Promise<LookupDetails> {
    const movie = await this.get<KpMovieDetails>(`/v1.5/movie/${id}`);
    const directors = (movie.persons ?? [])
      .filter(person => person.enProfession === 'director')
      .map(person => clean(person.name) ?? clean(person.enName))
      .filter(Boolean)
      .slice(0, 2);
    return {
      title: clean(movie.name) ?? clean(movie.alternativeName),
      genre: pickGenre(movie.genres ?? []),
      director: clean(directors.join(', ')),
      posterUrls: [movie.poster?.url, movie.poster?.previewUrl].filter((url): url is string => typeof url === 'string'),
    };
  }

  private get<T>(path: string, params: Record<string, string> = {}) {
    const query = Object.keys(params).length ? `?${new URLSearchParams(params)}` : '';
    return fetchJson<T>(this.fetcher, `${this.credentials.baseUrl}${path}${query}`, { 'X-API-KEY': this.credentials.apiKey ?? '' });
  }
}

const seriesTypes = new Set(['tv-series', 'animated-series', 'tv-show']);

type Genres = { name?: string | null }[];
interface KpMovie { id: number; name?: string | null; alternativeName?: string | null; enName?: string | null; type?: string | null; year?: number | null; isSeries?: boolean | null; genres?: Genres | null }
interface KpPerson { id: number; name?: string | null; enName?: string | null; birthday?: string | null; movies?: unknown[] | null; profession?: { value?: string | null }[] | null }
interface KpMovieDetails {
  name?: string | null;
  alternativeName?: string | null;
  genres?: Genres | null;
  poster?: { url?: string | null; previewUrl?: string | null } | null;
  persons?: { name?: string | null; enName?: string | null; enProfession?: string | null }[] | null;
}
