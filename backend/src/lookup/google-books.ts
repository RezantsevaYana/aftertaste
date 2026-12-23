import { MAX_ITEMS, clean, dedupe, fetchJson, type Fetcher, type LookupItem } from './lookup.js';

const API = 'https://www.googleapis.com/books/v1/volumes';

/** Google Books: works without a key (shared quota), a key raises the limit. */
export class GoogleBooksProvider {
  readonly source = 'Google Books';
  readonly enabled = true;

  constructor(
    private readonly apiKey: string | undefined,
    private readonly fetcher: Fetcher,
  ) {}

  async searchTitles(query: string): Promise<LookupItem[]> {
    const volumes = await this.search(query);
    // One book comes in many editions: keep the first per title and author, without the edition year.
    return dedupe(volumes.flatMap(volume => {
      const title = clean(volume.title);
      if (!title) return [];
      const author = authorsOf(volume);
      return [{ label: title, meta: author, fill: { title, author } }];
    })).slice(0, MAX_ITEMS);
  }

  async searchAuthors(query: string): Promise<LookupItem[]> {
    const needle = query.toLocaleLowerCase('ru');
    const seen = new Set<string>();
    const items: LookupItem[] = [];
    for (const volume of await this.search(`inauthor:${query}`)) {
      for (const raw of volume.authors ?? []) {
        const author = clean(raw);
        const key = author?.toLocaleLowerCase('ru');
        if (!author || !key || seen.has(key) || !key.split(/[\s.-]+/).some(word => word.startsWith(needle.split(/\s+/)[0]!))) continue;
        seen.add(key);
        items.push({ label: author, meta: clean(volume.title), fill: { author } });
      }
    }
    return items.slice(0, MAX_ITEMS);
  }

  private async search(q: string) {
    const params = new URLSearchParams({ q, printType: 'books', maxResults: '15', projection: 'lite' });
    if (this.apiKey) params.set('key', this.apiKey);
    const data = await fetchJson<{ items?: { volumeInfo?: Volume }[] }>(this.fetcher, `${API}?${params}`);
    return (data.items ?? []).flatMap(item => (item.volumeInfo ? [item.volumeInfo] : []));
  }
}

const authorsOf = (volume: Volume) => clean((volume.authors ?? []).slice(0, 2).join(', '));

interface Volume { title?: string; authors?: string[] }
