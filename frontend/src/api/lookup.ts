import type { ContentType } from '@/entities/entry'
import { apiRequest } from '@/api/http'

export type LookupField = 'title' | 'director' | 'author' | 'artist'
export interface LookupFill { title?: string; director?: string; author?: string; artist?: string; genre?: string }
export interface LookupItem {
  label: string
  meta?: string
  fill: LookupFill
  /** Есть подробности (режиссёр, жанр) — их берём отдельным запросом, когда вариант выбран. */
  ref?: string
}
export interface LookupResult { items: LookupItem[]; source: string | null }

/** Категории, для которых сервер ищет во внешних каталогах. */
export const lookupTypes: readonly ContentType[] = ['film', 'series', 'book', 'song', 'album']

// Подсказки — необязательное удобство: не повторяем запрос и не ждём долго.
export function searchLookup(type: ContentType, field: LookupField, q: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ type, field, q })
  return apiRequest<LookupResult>(`/lookup/search?${params}`, { signal, retry: false, silent: true })
}

export function loadLookupDetails(ref: string, signal?: AbortSignal) {
  return apiRequest<{ fill: LookupFill }>(`/lookup/details?${new URLSearchParams({ ref })}`, { signal, retry: false, silent: true })
}

/** Постер фильма или сериала, обложка книги или альбома: сервер сам скачал и проверил картинку, пришёл data URL. */
export function loadLookupPoster(ref: string, signal?: AbortSignal) {
  return apiRequest<{ poster: string | null }>(`/lookup/poster?${new URLSearchParams({ ref })}`, { signal, retry: false, silent: true })
}
