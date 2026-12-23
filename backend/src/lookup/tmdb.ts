import { MAX_ITEMS, capitalize, clean, fetchJson, hasCyrillic, joinMeta, year, type Fetcher, type LookupFill, type LookupItem } from './lookup.js';

const API = 'https://api.themoviedb.org/3';

/**
 * TMDB: films, series and people. Search results are cheap; director and genres
 * need one more request, made only when the user picks a result (see details()).
 */
export class TmdbProvider {
  readonly source = 'TMDB';

  constructor(
    private readonly credentials: { token?: string; apiKey?: string },
    private readonly fetcher: Fetcher,
  ) {}

  get enabled() {
    return Boolean(this.credentials.token || this.credentials.apiKey);
  }

  async searchTitles(kind: 'movie' | 'tv', query: string): Promise<LookupItem[]> {
    const data = await this.get<{ results?: TmdbTitle[] }>(`/search/${kind}`, { query, include_adult: 'false' });
    return (data.results ?? []).slice(0, MAX_ITEMS).flatMap(result => {
      const title = clean(result.title ?? result.name);
      if (!title) return [];
      const original = clean(result.original_title ?? result.original_name);
      return [{
        label: title,
        meta: joinMeta(year(result.release_date ?? result.first_air_date), original && original !== title ? original : undefined),
        fill: { title },
        ref: `tmdb:${kind}:${result.id}`,
      }];
    });
  }

  async searchPeople(query: string): Promise<LookupItem[]> {
    const data = await this.get<{ results?: TmdbPersonResult[] }>('/search/person', { query, include_adult: 'false' });
    const people = (data.results ?? []).filter(person => clean(person.name));
    // Directors first: the field is «Режиссёр», but an actor-director should still be found.
    people.sort((a, b) => Number(b.known_for_department === 'Directing') - Number(a.known_for_department === 'Directing'));
    return people.slice(0, MAX_ITEMS).map(person => {
      const name = clean(person.name)!;
      const known = (person.known_for ?? []).map(work => clean(work.title ?? work.name)).filter(Boolean).slice(0, 2).join(', ');
      return {
        label: name,
        meta: joinMeta(person.known_for_department === 'Directing' ? 'режиссёр' : undefined, known || undefined),
        fill: { director: name },
        ref: `tmdb:person:${person.id}`,
      };
    });
  }

  async details(kind: 'movie' | 'tv' | 'person', id: string): Promise<LookupFill> {
    if (kind === 'person') return { director: await this.personName(id) };
    if (kind === 'movie') {
      const movie = await this.get<TmdbDetails>(`/movie/${id}`, { append_to_response: 'credits' });
      const directorIds = (movie.credits?.crew ?? []).filter(member => member.job === 'Director').map(member => member.id);
      return { title: clean(movie.title), genre: pickGenre(movie.genres), director: await this.peopleNames(directorIds) };
    }
    const show = await this.get<TmdbDetails>(`/tv/${id}`);
    return { title: clean(show.name), genre: pickGenre(show.genres), director: await this.peopleNames((show.created_by ?? []).map(person => person.id)) };
  }

  private async peopleNames(ids: number[]) {
    const names = await Promise.all(ids.slice(0, 2).map(id => this.personName(String(id)).catch(() => undefined)));
    return clean(names.filter(Boolean).join(', '));
  }

  /** TMDB keeps people under their original name; a Russian spelling, if any, is among the aliases. */
  private async personName(id: string) {
    const person = await this.get<{ name?: string; also_known_as?: string[] }>(`/person/${id}`);
    const name = clean(person.name);
    if (name && hasCyrillic(name)) return name;
    return clean((person.also_known_as ?? []).find(alias => hasCyrillic(alias) && !/[^\s\p{Script=Cyrillic}.'-]/u.test(alias))) ?? name;
  }

  private get<T>(path: string, params: Record<string, string> = {}) {
    const search = new URLSearchParams({ language: 'ru-RU', ...params });
    if (!this.credentials.token && this.credentials.apiKey) search.set('api_key', this.credentials.apiKey);
    const headers: Record<string, string> = this.credentials.token ? { Authorization: `Bearer ${this.credentials.token}` } : {};
    return fetchJson<T>(this.fetcher, `${API}${path}?${search}`, headers);
  }
}

// TMDB's Russian genre names, mapped to the form's presets where they differ.
const genreAliases: Record<string, string | null> = {
  'мультфильм': 'Анимация',
  'история': 'Исторический',
  'телевизионный фильм': null,
  'музыка': null,
  'боевик и приключения': 'Боевик',
  'нф и фэнтези': 'Фантастика',
  'война и политика': 'Военный',
  'детский': 'Семейный',
  'новости': null,
  'ток-шоу': null,
  'мыльная опера': 'Мелодрама',
  'реалити-шоу': 'Реалити-шоу',
};

function pickGenre(genres: { name?: string }[] = []) {
  for (const genre of genres) {
    const name = clean(genre.name)?.toLocaleLowerCase('ru');
    if (!name) continue;
    const alias = genreAliases[name];
    if (alias === null) continue;
    return alias ?? capitalize(name);
  }
  return undefined;
}

interface TmdbTitle { id: number; title?: string; name?: string; original_title?: string; original_name?: string; release_date?: string; first_air_date?: string }
interface TmdbPersonResult { id: number; name?: string; known_for_department?: string; known_for?: { title?: string; name?: string }[] }
interface TmdbDetails {
  title?: string;
  name?: string;
  genres?: { name?: string }[];
  credits?: { crew?: { id: number; job?: string }[] };
  created_by?: { id: number }[];
}
