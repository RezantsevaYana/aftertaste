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
    const typed = words(query);
    const seen = new Set<string>();
    const items: LookupItem[] = [];
    // Plain search, not `inauthor:`: Google finds nothing for «inauthor:Улицкая» but 364 books for «Улицкая».
    // Authors are filtered by the typed words below, so writers about her do not slip in.
    for (const volume of await this.search(query)) {
      for (const raw of volume.authors ?? []) {
        const author = clean(raw);
        const key = author?.toLocaleLowerCase('ru');
        if (!author || !key || seen.has(key)) continue;
        // Every typed word starts some word of the name: «людмила ул» → Людмила Улицкая, not every Людмила.
        const name = words(author);
        if (!typed.every(part => name.some(word => word.startsWith(part)))) continue;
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

const words = (text: string) => text.toLocaleLowerCase('ru').replace(/ё/g, 'е').split(/[\s.,-]+/).filter(Boolean);

const authorsOf = (volume: Volume) => clean((volume.authors ?? []).slice(0, 2).join(', '));

interface Volume { title?: string; authors?: string[] }
