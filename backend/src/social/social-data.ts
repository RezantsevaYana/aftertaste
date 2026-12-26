import { createHash } from 'node:crypto';
import type { Entry as DatabaseEntry, Prisma } from '@prisma/client';

export const publicUserSelect = {
  id: true,
  handle: true,
  firstName: true,
  lastName: true,
  avatar: true,
} as const;
export type PublicUser = Prisma.UserGetPayload<{
  select: typeof publicUserSelect;
}>;
export const personName = (
  user: Pick<PublicUser, 'firstName' | 'lastName' | 'handle'>,
) => [user.firstName, user.lastName].filter(Boolean).join(' ') || user.handle;
export const categoryKey = (
  entry: Pick<DatabaseEntry, 'type' | 'customCategoryId'>,
) =>
  entry.type === 'song' || entry.type === 'album'
    ? 'music'
    : entry.type === 'custom'
      ? `custom:${entry.customCategoryId}`
      : entry.type;
export const normalize = (value: string) =>
  value.trim().normalize('NFKC').toLocaleLowerCase('ru').replace(/\s+/g, ' ');
export const pair = (a: string, b: string) => {
  const [lowId, highId] = [a, b].sort();
  return { lowId: lowId!, highId: highId! };
};

// A recommendation contains bibliographic metadata only, never reviews, dates,
// photos, or the owner's private companions.
export function workSnapshot(
  entry: DatabaseEntry & { customCategory?: { name: string } | null },
) {
  return {
    type: entry.type,
    title: entry.title,
    artist: entry.artist,
    author: entry.author,
    director: entry.director,
    genre: entry.genre,
    customCategoryName:
      entry.type === 'custom'
        ? (entry.customCategory?.name ?? 'Своя категория')
        : null,
  };
}
export type WorkSnapshot = ReturnType<typeof workSnapshot>;
// Photos copied with «В мои планы» (2026-12-23, «Взять фото» on by default). Never part of
// the snapshot: they are read from the source entry at the moment of copying, when the
// user is allowed to see them, and the copy stays the user's own.
export function entryPhotos(
  entry: Pick<DatabaseEntry, 'photo' | 'photos' | 'primaryPhotoIndex'>,
) {
  return {
    photo: entry.photo,
    photos: entry.photos,
    primaryPhotoIndex: entry.primaryPhotoIndex,
  };
}
export function workKey(
  work: Pick<
    WorkSnapshot,
    'type' | 'title' | 'artist' | 'author' | 'director'
  > & { customCategoryName?: string | null },
) {
  return createHash('sha256')
    .update(
      JSON.stringify([
        work.type,
        normalize(work.title),
        normalize(work.author ?? work.artist ?? work.director ?? ''),
        work.type === 'custom' ? normalize(work.customCategoryName ?? '') : '',
      ]),
    )
    .digest('hex');
}
export function readSnapshot(value: Prisma.JsonValue): WorkSnapshot {
  // This JSON is written exclusively by workSnapshot, not accepted from API bodies.
  return value as unknown as WorkSnapshot;
}
export interface Companion {
  userId: string | null;
  name: string;
}
export function readCompanions(value: unknown): Companion[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Companion =>
    Boolean(
      item &&
      typeof item === 'object' &&
      'name' in item &&
      typeof item.name === 'string' &&
      'userId' in item &&
      (item.userId === null || typeof item.userId === 'string'),
    ),
  );
}
/** Whether the user is marked in the entry's «С кем»: a plan's invitee may open that plan. */
export const invitedTo = (entry: { companions: unknown }, userId: string) =>
  readCompanions(entry.companions).some((person) => person.userId === userId);

// A direct invitation shares work metadata and the dates/place of a joint experience.
// Rating, review, photos and other companions are deliberately excluded.
export function companionSnapshot(
  entry: DatabaseEntry & { customCategory?: { name: string } | null },
) {
  return {
    ...workSnapshot(entry),
    lectureFormat: entry.lectureFormat,
    venue: entry.venue,
    theatreGenre: entry.theatreGenre,
    month: entry.month,
    date: entry.date,
    dateStart: entry.dateStart,
  };
}
// Demo (2026-12-22): what friends see is open to every signed-in user — photos, reviews
// shared with friends, plans. A «Только я» review and hidden plans stay closed; advice and
// «С кем» remain between friends. OPEN_PROFILES=false returns friends-only access.
export const profilesOpen = () => process.env.OPEN_PROFILES !== 'false';

/** The entry's main photo for a small cover in lists (advice, invitations); null — show the category cover. */
export function primaryPhoto(
  entry: { photo: string | null; photos: string[]; primaryPhotoIndex: number | null } | null | undefined,
): string | null {
  if (!entry) return null;
  const photos = entry.photos.length ? entry.photos : entry.photo ? [entry.photo] : [];
  return photos[entry.primaryPhotoIndex ?? 0] ?? photos[0] ?? null;
}
