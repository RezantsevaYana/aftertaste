import { apiRequest, ApiError } from '@/api/http'
import type { User } from '@/api/auth'
import type { FeedbackKind } from '@/api/feedback'

export interface AdminQuery {
  page?: number
  q?: string
  state?: string
  status?: string
  category?: string
  kind?: string
}
export interface AdminList<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}
export interface AdminUser extends Omit<User, 'avatar'> {
  role: 'user' | 'admin'
  blockedAt: string | null
  createdAt: string
  _count: { entries: number }
}
export interface AdminEntry {
  id: string
  title: string
  type: string
  status: 'done' | 'plan'
  rating: number | null
  genre: string | null
  createdAt: string
  updatedAt: string
  user: { id: string; handle: string; email: string } | null
  customCategory: { name: string } | null
}
export interface AdminEntryDetail extends AdminEntry {
  author: string | null
  director: string | null
  artist: string | null
  lectureFormat: string | null
  venue: string | null
  theatreGenre: string | null
  month: string | null
  date: string | null
  dateStart: string | null
  plannedDate: string | null
  reviewVisibility: 'private' | 'friends' | null
  effectiveReviewVisibility: 'private' | 'friends'
  categoryName: string
  categoryEnabled: boolean
  user:
    | (NonNullable<AdminEntry['user']> & {
        blockedAt: string | null
        plansVisible: boolean
      })
    | null
}
export interface AdminCategory {
  key: string
  name: string
  icon: string
  defaultEnabled: boolean
  sortOrder: number
  updatedAt: string
  count: number
}
export interface AdminCategories {
  defaults: AdminCategory[]
  custom: {
    id: string
    name: string
    createdAt: string
    user: { handle: string }
    _count: { entries: number }
  }[]
  customTotal: number
  page: number
  pageSize: number
}
export interface AuditItem {
  id: string
  actor: { handle: string } | null
  action: string
  targetType: string
  targetId: string
  before: unknown
  after: unknown
  createdAt: string
}
export interface AdminSummary {
  users: number
  entries: number
  plans: number
  blocked: number
  feedback: number
}
export interface AdminFeedback {
  id: string
  kind: FeedbackKind
  text: string
  createdAt: string
  /** Когда отмечено «Сделано»; null — ещё не сделано. */
  resolvedAt: string | null
  user: { handle: string; email: string }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  try {
    return await apiRequest<T>(`/admin${path}`, options)
  } catch (cause) {
    if (cause instanceof ApiError && [401, 403].includes(cause.status))
      window.dispatchEvent(
        new CustomEvent('aftertaste:admin-access', { detail: cause.status }),
      )
    throw cause
  }
}
function params(query: AdminQuery) {
  const values = new URLSearchParams()
  for (const [key, value] of Object.entries(query))
    if (value !== undefined && value !== '') values.set(key, String(value))
  return values.toString()
}
export const adminMe = () => request<User>('/me')
export const adminSummary = () => request<AdminSummary>('/summary')
export const adminUsers = (query: AdminQuery, signal?: AbortSignal) =>
  request<AdminList<AdminUser>>(`/users?${params(query)}`, { signal })
export const adminEntries = (query: AdminQuery, signal?: AbortSignal) =>
  request<AdminList<AdminEntry>>(`/entries?${params(query)}`, { signal })
export const adminCategories = (query: AdminQuery, signal?: AbortSignal) =>
  request<AdminCategories>(`/categories?${params(query)}`, { signal })
export const adminAudit = (query: AdminQuery, signal?: AbortSignal) =>
  request<AdminList<AuditItem>>(`/audit?${params(query)}`, { signal })
export const adminFeedback = (query: AdminQuery, signal?: AbortSignal) =>
  request<AdminList<AdminFeedback & { photoCount: number }>>(
    `/feedback?${params(query)}`,
    { signal },
  )
export const adminFeedbackItem = (id: string, signal?: AbortSignal) =>
  request<AdminFeedback & { photos: string[] }>(
    `/feedback/${encodeURIComponent(id)}`,
    { signal },
  )
export const setFeedbackResolved = (id: string, resolved: boolean) =>
  request<{ id: string; resolvedAt: string | null }>(
    `/feedback/${encodeURIComponent(id)}/status`,
    { method: 'PATCH', body: JSON.stringify({ resolved }) },
  )
export const deleteFeedback = (id: string) =>
  request(`/feedback/${encodeURIComponent(id)}`, { method: 'DELETE' })
export const setUserBlocked = (user: AdminUser) =>
  request(`/users/${encodeURIComponent(user.id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({
      blocked: !user.blockedAt,
      expectedBlocked: !!user.blockedAt,
    }),
  })
export const saveAdminCategory = (
  category: Pick<
    AdminCategory,
    'key' | 'name' | 'icon' | 'defaultEnabled' | 'sortOrder' | 'updatedAt'
  >,
) =>
  request<AdminCategory>(`/categories/${encodeURIComponent(category.key)}`, {
    method: 'PATCH',
    body: JSON.stringify(category),
  })

export const adminEntry = (id: string, signal?: AbortSignal) =>
  request<AdminEntryDetail>(`/entries/${encodeURIComponent(id)}`, { signal })

export const deleteAdminUser = (
  id: string,
  confirmEmail: string,
  userRequestConfirmed: boolean,
) =>
  request<{ deleted: boolean; entriesDeleted: number }>(
    `/users/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      body: JSON.stringify({ confirmEmail, userRequestConfirmed }),
    },
  )
