/** Fields the entry form can fill from a suggestion. */
export interface LookupFill {
  title?: string;
  director?: string;
  author?: string;
  artist?: string;
  genre?: string;
}

export interface LookupItem {
  label: string;
  /** Secondary line: year, original title, author, artist. */
  meta?: string;
  fill: LookupFill;
  /** Opaque id for /api/lookup/details: the provider knows more than the search result shows (director, genre). */
  ref?: string;
}

export interface LookupResult {
  items: LookupItem[];
  /** Shown under the list: TMDB and MusicBrainz ask for attribution. */
  source: string | null;
}

export type LookupField = 'title' | 'director' | 'author' | 'artist';
export const lookupTypes = ['film', 'series', 'book', 'song', 'album'] as const;
export type LookupType = (typeof lookupTypes)[number];

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export const MAX_ITEMS = 6;
const TIMEOUT_MS = 4000;

export async function fetchJson<T>(fetcher: Fetcher, url: string, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetcher(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return (await response.json()) as T;
}

/** Third-party text goes into 200-character entry fields; drop anything empty or odd. */
export function clean(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, 200) : undefined;
}

export const year = (date: unknown) => (typeof date === 'string' && /^\d{4}/.test(date) ? date.slice(0, 4) : undefined);

export const joinMeta = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ') || undefined;

export const hasCyrillic = (text: string) => /[а-яё]/i.test(text);

export function capitalize(text: string) {
  return text ? text[0]!.toLocaleUpperCase('ru') + text.slice(1) : text;
}

export function dedupe(items: LookupItem[]) {
  const seen = new Set<string>();
  return items.filter(item => {
    const key = `${item.label}|${item.meta ?? ''}`.toLocaleLowerCase('ru');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
