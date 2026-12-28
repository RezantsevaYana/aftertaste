import sharp from 'sharp';
import { assertImageData } from '../media/image-data.js';
import type { Fetcher } from './lookup.js';

// Only the catalogues' own image CDNs: the URL comes from a catalogue answer, never from the browser,
// but a hostile or broken answer still must not make the server fetch anything else.
const POSTER_HOSTS = new Set(['image.tmdb.org', 'image.openmoviedb.com', 'avatars.mds.yandex.net', 'st.kp.yandex.net', 'coverartarchive.org', 'archive.org']);
// Kinopoisk posters now come from Yandex CDN hosts with random names («cdnrr….svc.cdn.yandex.net»):
// the shared CDN is accepted only for Kinopoisk's own image path.
const KINOPOISK_CDN = /^[a-z0-9-]+\.svc\.cdn\.yandex\.net$/;
const KINOPOISK_PATH = '/get-kinopoisk-image/';
// Cover Art Archive redirects to archive.org and then to a storage node such as «dn710709.ca.archive.org».
const ARCHIVE_NODE = /^[a-z0-9-]+(\.[a-z0-9-]+)?\.archive\.org$/;
const MAX_REDIRECTS = 3;
// Google answers a missing scan with a thin «image not available» strip (300×48): not a cover.
const MAX_ASPECT = 3;
const MIN_SIDE = 64;
const MAX_DOWNLOAD_BYTES = 10 * 1024 * 1024;
const MAX_SIDE = 1200;
const TIMEOUT_MS = 8000;

export function isPosterUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return false;
    const host = url.hostname;
    return POSTER_HOSTS.has(host)
      || (KINOPOISK_CDN.test(host) && url.pathname.startsWith(KINOPOISK_PATH))
      || (host === 'books.google.com' && url.pathname === '/books/content')
      || ARCHIVE_NODE.test(host);
  } catch {
    return false;
  }
}

/**
 * Downloads a catalogue poster or cover and turns it into the same kind of data URL the photo field uploads:
 * JPEG, at most 1200 px on the long side, checked by media/image-data.ts like any user upload.
 * Addresses go best first; the next one is tried when an image is missing or is not cover-shaped.
 */
export async function downloadPoster(fetcher: Fetcher, urls: readonly string[]): Promise<string> {
  let lastError: unknown = new Error('No poster address');
  for (const url of urls) {
    try {
      return await downloadOne(fetcher, url);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

async function downloadOne(fetcher: Fetcher, url: string) {
  const response = await follow(fetcher, url);
  const declared = Number(response.headers.get('content-length'));
  if (declared > MAX_DOWNLOAD_BYTES) throw new Error('Poster is too large');
  const source = await readLimited(response, MAX_DOWNLOAD_BYTES);
  const image = sharp(source, { limitInputPixels: 40_000_000, failOn: 'error' });
  const { width, height } = await image.metadata();
  const [short, long] = width < height ? [width, height] : [height, width];
  if (short < MIN_SIDE || long / short > MAX_ASPECT) throw new Error(`Poster is not cover-shaped (${width}×${height})`);
  const jpeg = await image
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  const dataUrl = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
  await assertImageData(dataUrl);
  return dataUrl;
}

/** Redirects by hand: every hop, not only the last, has to be an allowed image host. */
async function follow(fetcher: Fetcher, start: string) {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPosterUrl(url)) throw new Error(`Poster host is not allowed: ${new URL(url).host}`);
    const response = await fetcher(url, { headers: { Accept: 'image/*' }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      url = new URL(location, url).toString();
      continue;
    }
    if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
    return response;
  }
  throw new Error('Too many poster redirects');
}

async function readLimited(response: Response, limit: number) {
  if (!response.body) return Buffer.from(await response.arrayBuffer());
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > limit) throw new Error('Poster is too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
