import { apiRequest } from '@/api/http'
import type { CatalogCategory } from '@/entities/entry'

export type ReviewVisibility = 'private' | 'friends'
export interface AccountCategory {
  key: CatalogCategory
  name: string
  icon: string
  custom: boolean
  customCategoryId: string | null
  enabled: boolean
  reviewVisibility: ReviewVisibility
  count: number
}
export interface AccountSettings {
  plansVisible: boolean
  searchable: boolean
  onboardingCompleted: boolean
  /** Демо: то, что открыто друзьям, видят все пользователи. */
  profilesOpen: boolean
  categories: AccountCategory[]
}
export const selectCategories = (keys: CatalogCategory[]) =>
  apiRequest<AccountSettings>('/account/categories', { method: 'PATCH', body: JSON.stringify({ keys }) })
export const completeOnboarding = () =>
  apiRequest<AccountSettings>('/account/onboarding/complete', { method: 'POST' })
export const loadSettings = () => apiRequest<AccountSettings>('/account/settings')
export const updateCategory = (key: CatalogCategory, changes: { enabled?: boolean; reviewVisibility?: ReviewVisibility }) =>
  apiRequest<AccountSettings>(`/account/categories/${encodeURIComponent(key)}`, { method: 'PATCH', body: JSON.stringify(changes) })
export const createCategory = (name: string) =>
  apiRequest<AccountSettings>('/account/categories', { method: 'POST', body: JSON.stringify({ name }) })
export interface DeleteCategoryOptions {
  entries?: 'move' | 'delete'
  targetKey?: CatalogCategory
  expectedCount: number
}
export const deleteCategory = (key: CatalogCategory, options: DeleteCategoryOptions) =>
  apiRequest<AccountSettings>(`/account/categories/${encodeURIComponent(key)}`, { method: 'DELETE', body: JSON.stringify(options) })
export const updatePrivacy = (privacy: { plansVisible?: boolean; searchable?: boolean }) =>
  apiRequest<AccountSettings>('/account/privacy', { method: 'PATCH', body: JSON.stringify(privacy) })
