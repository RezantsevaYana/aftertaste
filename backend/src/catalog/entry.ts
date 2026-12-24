import { validEntryImageFields } from '../media/image-data.js';

export const contentTypes = ['book', 'film', 'series', 'theatre', 'song', 'album', 'exhibition', 'concert', 'podcast', 'lecture', 'custom'] as const;
export const theatreGenres = ['theatre', 'opera', 'ballet', 'musical', 'other'] as const;
export const futureDateMessage = 'Дата ещё не наступила. Выбери сегодня или раньше.';
export const lectureFormats = ['online', 'offline'] as const;

export interface Entry {
  id: string;
  type: (typeof contentTypes)[number];
  title: string;
  status?: 'done' | 'plan';
  plannedDate?: string;
  rating: number | null;
  review: string;
  month: string | null;
  date?: string;
  dateStart?: string;
  photo?: string;
  photos?: string[];
  primaryPhotoIndex?: number;
  theatreGenre?: (typeof theatreGenres)[number];
  lectureFormat?: (typeof lectureFormats)[number];
  venue?: string;
  artist?: string;
  author?: string;
  director?: string;
  genre?: string;
  customCategoryId?: string;
  customCategoryName?: string;
  companions?: { userId: string | null; name: string }[];
  source?: { userId: string | null; name: string; kind: string };
  reviewVisibility?: 'inherit' | 'private' | 'friends';
}

const isDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
  new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

/**
 * Впечатление — о том, что уже было. Часового пояса пользователя сервер не знает,
 * поэтому «сегодня» здесь — самое раннее на Земле (UTC+14); точный день проверяет форма.
 */
export function isFutureImpression(entry: Pick<Entry, 'status' | 'date' | 'month'>, now = new Date()): boolean {
  const date = entry.date ?? entry.month;
  if (entry.status === 'plan' || !date) return false;
  const today = new Date(now.getTime() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return date > today.slice(0, date.length);
}

export function validateEntry(value: unknown): value is Entry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  const planned = entry.status === 'plan';
  const statusValid = entry.status === undefined || entry.status === 'done' || planned;
  const plannedDateValid = entry.plannedDate === undefined ||
    (isDate(entry.plannedDate) && entry.plannedDate >= '1900-01-01' && entry.plannedDate <= '2100-12-31');
  const dateStartValid = entry.dateStart === undefined ||
    ((entry.type === 'book' || entry.type === 'series') && isDate(entry.dateStart) &&
      isDate(entry.date) && entry.dateStart <= entry.date);
  const dateValid = entry.date === undefined ||
    (isDate(entry.date) && entry.date.slice(0, 7) === entry.month);
  const photosValid = validEntryImageFields(entry);
  return typeof entry.id === 'string' && entry.id.length > 0 &&
    (entry.type === 'custom'
      ? typeof entry.customCategoryId === 'string' && /^[a-f0-9-]{36}$/i.test(entry.customCategoryId)
      : entry.customCategoryId === undefined) &&
    (entry.reviewVisibility === undefined || entry.reviewVisibility === 'inherit' || entry.reviewVisibility === 'private' || entry.reviewVisibility === 'friends') &&
    contentTypes.includes(entry.type as (typeof contentTypes)[number]) &&
    typeof entry.title === 'string' && entry.title.trim().length > 0 && entry.title.length <= 200 &&
    typeof entry.review === 'string' && entry.review.length <= 10_000 &&
    statusValid && plannedDateValid &&
    (planned
      ? entry.rating === null && entry.month === null && entry.date === undefined && entry.dateStart === undefined
      // Дата впечатления необязательна (2026-12-24): «смотрел, но не помню когда» — month = null, без date.
      : (entry.month === null || (typeof entry.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(entry.month))) &&
        Number.isInteger(entry.rating) && Number(entry.rating) >= 1 && Number(entry.rating) <= 10) &&
    dateValid && dateStartValid && photosValid &&
    (entry.primaryPhotoIndex === undefined ||
      (Array.isArray(entry.photos) && Number.isInteger(entry.primaryPhotoIndex) &&
       Number(entry.primaryPhotoIndex) >= 0 && Number(entry.primaryPhotoIndex) < entry.photos.length)) &&
    (entry.theatreGenre === undefined || theatreGenres.includes(entry.theatreGenre as (typeof theatreGenres)[number])) &&
    (entry.lectureFormat === undefined || (entry.type === 'lecture' && lectureFormats.includes(entry.lectureFormat as (typeof lectureFormats)[number]))) &&
    // An online lecture has no place.
    (entry.lectureFormat !== 'online' || entry.venue === undefined) &&
    (entry.venue === undefined || (typeof entry.venue === 'string' && entry.venue.length <= 200)) &&
    (entry.artist === undefined || (typeof entry.artist === 'string' && entry.artist.length <= 200)) &&
    (entry.author === undefined || (entry.type === 'book' && typeof entry.author === 'string' && entry.author.trim().length > 0 && entry.author.length <= 200)) &&
    (entry.director === undefined || (['film', 'series', 'theatre'].includes(String(entry.type)) && typeof entry.director === 'string' && entry.director.trim().length > 0 && entry.director.length <= 200)) &&
    (entry.genre === undefined || (['book', 'film', 'series', 'song', 'album'].includes(String(entry.type)) && typeof entry.genre === 'string' && entry.genre.trim().length > 0 && entry.genre.length <= 200)) &&
    (planned || !['album', 'song'].includes(String(entry.type)) || (typeof entry.artist === 'string' && entry.artist.trim().length > 0));
}
