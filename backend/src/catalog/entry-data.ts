import type { Prisma } from '@prisma/client';
import type { Entry } from './entry.js';

export function entryCreateData(
  entry: Entry,
): Prisma.EntryUncheckedCreateInput {
  return {
    id: entry.id,
    type: entry.type,
    title: entry.title,
    status: entry.status ?? 'done',
    plannedDate: entry.plannedDate ?? null,
    rating: entry.rating,
    review: entry.review,
    month: entry.month,
    date: entry.date ?? null,
    dateStart: entry.dateStart ?? null,
    photo: entry.photo ?? null,
    photos: entry.photos ?? [],
    primaryPhotoIndex: entry.primaryPhotoIndex ?? null,
    theatreGenre: entry.theatreGenre ?? null,
    lectureFormat: entry.lectureFormat ?? null,
    venue: entry.venue ?? null,
    artist: entry.artist ?? null,
    author: entry.author ?? null,
    director: entry.director ?? null,
    genre: entry.genre ?? null,
    customCategoryId:
      entry.type === 'custom' ? (entry.customCategoryId ?? null) : null,
    reviewVisibility:
      entry.reviewVisibility === 'friends' ||
      entry.reviewVisibility === 'private'
        ? entry.reviewVisibility
        : null,
  };
}
