import type { CatalogCategory, ContentType, Entry, EntryStatus } from '@/entities/entry'
import { ApiError, apiRequest, type ApiRequestOptions } from '@/api/http'

const request = <T>(path: string, options?: ApiRequestOptions) => apiRequest<T>(`/entries${path}`, options)

export interface CatalogQuery {
  status: EntryStatus
  category: CatalogCategory | 'all'
  q: string
  year: string
  month?: string
  from?: string
  to?: string
  cursor?: string
  limit?: number
  /** rating — только для впечатлений одной категории. */
  order?: CatalogOrder
}
export type CatalogOrder = 'date' | 'rating'
export interface CatalogPageResult {
  entries: Entry[]
  total: number
  groupCounts: Record<string, number>
  nextCursor: string | null
}
export interface CatalogMetadata {
  counts: Record<EntryStatus, number>
  years: string[]
  genreSuggestions: Partial<Record<ContentType, string[]>>
  /** Записей текущего раздела в каждой категории (ключ — music, book, custom:<id>…). */
  categories: Record<string, number>
}
export function loadEntries(query: CatalogQuery, signal?: AbortSignal): Promise<CatalogPageResult> {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== '') params.set(key, String(value))
  return request<CatalogPageResult>(`?${params}`, { signal })
}
export const loadCatalogMetadata = (status: EntryStatus, signal?: AbortSignal) => request<CatalogMetadata>(`/metadata?status=${status}`, { signal })
export type SuggestionField = 'director' | 'author' | 'artist' | 'venue'
export interface EntrySuggestion { type: ContentType; field: SuggestionField; value: string; count: number }
/** Уже введённые режиссёры, авторы, исполнители и места — самые частые первыми. */
export const loadEntrySuggestions = (signal?: AbortSignal) => request<{ values: EntrySuggestion[] }>('/suggestions', { signal })
export const loadEntry = (id: string) => request<Entry>(`/${encodeURIComponent(id)}`)

export type RandomPlanFilters = Pick<CatalogQuery, 'category' | 'q' | 'year' | 'month' | 'from' | 'to'> & { genres?: string[] }
export interface RandomPlanOptions {
  categories: { key: string; total: number; genres: { value: string; count: number }[] }[]
}
export const loadRandomPlanOptions = (signal?: AbortSignal) => request<RandomPlanOptions>('/random/options', { signal })
export interface RandomPlanResult {
  entry: Entry | null
  preview?: { id: string; title: string }[]
  total: number
}
export function loadRandomPlan(filters: RandomPlanFilters, excludeId?: string, signal?: AbortSignal): Promise<RandomPlanResult> {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries({ ...filters, excludeId })) {
    if (key === 'genres') {
      for (const genre of filters.genres ?? []) params.append('genre', genre)
    } else if (typeof value === 'string' && value !== '') params.set(key, value)
  }
  return request<RandomPlanResult>(`/random?${params}`, { signal })
}

export async function createEntry(entry: Entry): Promise<Entry> {
  try {
    return await request<Entry>('', { method: 'POST', body: JSON.stringify(entry), retry: true })
  } catch (error) {
    // id создаёт клиент. Если он занят, прошлая попытка дошла до сервера, а ответ потерялся: дубль не нужен.
    if (error instanceof ApiError && error.status === 409) return updateEntry(entry)
    throw error
  }
}

export function updateEntry(entry: Entry): Promise<Entry> {
  return request<Entry>(`/${encodeURIComponent(entry.id)}`, {
    method: 'PUT',
    body: JSON.stringify(entry),
  })
}

export function deleteEntry(id: string): Promise<void> {
  return request<void>(`/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
