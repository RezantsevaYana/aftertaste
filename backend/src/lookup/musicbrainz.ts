import { MAX_ITEMS, clean, dedupe, fetchJson, joinMeta, year, type Fetcher, type LookupItem } from './lookup.js';

const API = 'https://musicbrainz.org/ws/2';
// MusicBrainz allows one request per second per application.
const MIN_INTERVAL_MS = 1100;
const MAX_WAITING = 3;

/** MusicBrainz: tracks, albums and artists. No key, but a descriptive User-Agent is required. */
export class MusicBrainzProvider {
  readonly source = 'MusicBrainz';
  readonly enabled = true;
  private queue: Promise<unknown> = Promise.resolve();
  private waiting = 0;
  private lastRequest = 0;

  constructor(
    private readonly userAgent: string,
    private readonly fetcher: Fetcher,
    private readonly sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms)),
  ) {}

  async searchRecordings(query: string): Promise<LookupItem[]> {
    const data = await this.get<{ recordings?: Recording[] }>('recording', escape(query));
    return dedupe((data.recordings ?? []).flatMap(recording => {
      const title = clean(recording.title);
      if (!title) return [];
      const artist = credit(recording['artist-credit']);
      return [{ label: title, meta: artist, fill: { title, artist }, ...coverRef(recording.releases?.[0]?.['release-group']?.id) }];
    })).slice(0, MAX_ITEMS);
  }

  async searchAlbums(query: string): Promise<LookupItem[]> {
    const data = await this.get<{ 'release-groups'?: ReleaseGroup[] }>('release-group', `(${escape(query)}) AND primarytype:album`);
    return dedupe((data['release-groups'] ?? []).flatMap(group => {
      const title = clean(group.title);
      if (!title) return [];
      const artist = credit(group['artist-credit']);
      return [{ label: title, meta: joinMeta(artist, year(group['first-release-date'])), fill: { title, artist }, ...coverRef(group.id) }];
    })).slice(0, MAX_ITEMS);
  }

  async searchArtists(query: string): Promise<LookupItem[]> {
    const data = await this.get<{ artists?: Artist[] }>('artist', escape(query));
    return dedupe((data.artists ?? []).flatMap(artist => {
      const name = clean(artist.name);
      return name ? [{ label: name, meta: clean(artist.disambiguation), fill: { artist: name } }] : [];
    })).slice(0, MAX_ITEMS);
  }

  private get<T>(entity: string, query: string): Promise<T> {
    // Typing fast must not pile up a long queue: drop the request, the next keystroke asks again.
    if (this.waiting >= MAX_WAITING) return Promise.reject(new Error('MusicBrainz queue is full'));
    this.waiting++;
    const run = this.queue.then(async () => {
      const wait = this.lastRequest + MIN_INTERVAL_MS - Date.now();
      if (wait > 0) await this.sleep(wait);
      this.lastRequest = Date.now();
      const params = new URLSearchParams({ query, fmt: 'json', limit: '15' });
      return fetchJson<T>(this.fetcher, `${API}/${entity}?${params}`, { 'User-Agent': this.userAgent });
    });
    this.queue = run.catch(() => undefined).finally(() => this.waiting--);
    return run;
  }
}

export const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// The cover of a release group lives in the Cover Art Archive: no MusicBrainz request (and no rate-limit queue) is needed.
const coverRef = (id: unknown) => (typeof id === 'string' && MBID.test(id) ? { ref: `mb:rg:${id}` } : {});

export const albumCoverUrls = (id: string) => [`https://coverartarchive.org/release-group/${id}/front-500`];

// Lucene syntax: user text must not turn into operators.
const escape = (text: string) => text.replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, '\\$1');

function credit(credits: { name?: string; joinphrase?: string }[] = []) {
  return clean(credits.map(part => `${part.name ?? ''}${part.joinphrase ?? ''}`).join(''));
}

type Credits = { name?: string; joinphrase?: string }[];
interface Recording { title?: string; 'artist-credit'?: Credits; releases?: { 'release-group'?: { id?: string } }[] }
interface ReleaseGroup { id?: string; title?: string; 'first-release-date'?: string; 'artist-credit'?: Credits }
interface Artist { name?: string; disambiguation?: string }
