import { apiRequest } from '@/api/http'
import type { Person, SocialPerson } from '@/entities/person'
import type { ContentType, Entry, EntryDraft, ReactionKind } from '@/entities/entry'

export interface PeopleResult {
  users: SocialPerson[]
  nextCursor: string | null
  counts: { friends: number; requests: number; outgoing: number }
}
export interface Work {
  type: ContentType
  title: string
  artist: string | null
  author: string | null
  director: string | null
  genre: string | null
  customCategoryName: string | null
}
export interface Recommendation {
  id: string
  person: Person
  work: Work
  note: string
  createdAt: string
  /** Главное фото записи отправителя для миниатюры; null — обложка категории. */
  cover: string | null
  /** Входящий совет: открытая запись отправителя с его оценкой, если она доступна. */
  senderEntry?: { id: string; rating: number | null } | null
  /** Входящий совет: что с этим произведением в моей коллекции. */
  ownStatus?: 'done' | 'plan' | null
}
export type SentStatus = 'pending' | 'accepted' | 'completed' | 'known' | 'declined' | 'unfriended' | 'closed'
export interface SentRecommendation extends Recommendation {
  entryId: string
  status: SentStatus
  handledAt: string | null
  seen: boolean
  /** Оценка друга, когда произведение уже во впечатлениях и категория открыта. */
  rating: number | null
}
export interface FriendRequest {
  person: Person
  createdAt: string
}
export interface SocialEvent {
  id: string
  kind: 'friend' | 'recommendation' | 'companion' | 'reaction'
  person: Person
  work: Work | null
  /** Оценка друга в его записи (ответ на отметку); null — без оценки или скрыта. */
  rating: number | null
  /** Только у kind = 'reaction': какая реакция и на какую мою запись. */
  reaction?: ReactionKind
  entryId?: string
  createdAt: string
  seen: boolean
}
export type SeenScope = 'friends' | 'sent' | 'joint' | 'reactions'
/** Реакции на запись: числа видят все, кто видит запись; имена (people) — только владелец. */
export interface ReactionSummary {
  counts: Record<ReactionKind, number>
  mine: ReactionKind | null
  people: { person: Person; kind: ReactionKind; createdAt: string }[] | null
}
export interface PlanResult {
  id: string
  created: boolean
  status: 'done' | 'plan'
  categoryEnabled: boolean
}
/** ownStatus — что из этого уже есть у смотрящего (только в коллекции человека). */
export type RemoteEntry = Entry & { reviewHidden: boolean; ownStatus?: 'done' | 'plan' | null }
export type LinkedEntry = { owned: true; entryId: string } | { owned: false; ownerId: string; entry: RemoteEntry }
export async function loadEntryLink(id: string): Promise<LinkedEntry> {
  const data = await apiRequest<LinkedEntry>(`/social/entries/${path(id)}`)
  if (data.owned) return data
  return { ...data, entry: Object.fromEntries(Object.entries(data.entry).filter(([key, value]) => value !== null || ['rating', 'month'].includes(key))) as RemoteEntry }
}
export interface PersonCollection {
  person: SocialPerson
  canViewPlans: boolean
  entries: RemoteEntry[]
}
export interface Companion {
  userId: string | null
  name: string
}
const path = (id: string) => encodeURIComponent(id)
export function findPeople(tab = 'search', q = '', cursor?: string) {
  const params = new URLSearchParams({ tab, q, ...(cursor ? { cursor } : {}) })
  return apiRequest<PeopleResult>(`/social/people?${params}`)
}
export async function loadPerson(id: string): Promise<PersonCollection> {
  const data = await apiRequest<PersonCollection>(`/social/people/${path(id)}`)
  // Database nulls in optional bibliographic fields become the same shape as our catalog.
  return { ...data, entries: data.entries.map(entry => Object.fromEntries(Object.entries(entry).filter(([key, value]) => value !== null || ['rating', 'month'].includes(key)))) as RemoteEntry[] }
}
export const requestFriend = (id: string) => apiRequest<void>(`/social/friends/${path(id)}`, { method: 'POST' })
export const acceptFriend = (id: string) => apiRequest<void>(`/social/friends/${path(id)}/accept`, { method: 'POST' })
export const removeFriend = (id: string) => apiRequest<void>(`/social/friends/${path(id)}`, { method: 'DELETE' })
/** withPhotos: «Взять фото» — по умолчанию фото записи копируются вместе с ней. */
export const copyToPlans = (personId: string, entryId: string, withPhotos = true) => apiRequest<PlanResult>(`/social/people/${path(personId)}/entries/${path(entryId)}/plan`, { method: 'POST', body: JSON.stringify({ withPhotos }) })
export const markCollectionKnown = (personId: string, entryId: string, draft: EntryDraft & { useSourceCategory: boolean }) => apiRequest<{ id: string; created: boolean }>(`/social/people/${path(personId)}/entries/${path(entryId)}/known`, { method: 'POST', body: JSON.stringify(draft) })
export const loadRecommendations = () => apiRequest<{ incoming: Recommendation[]; sent: SentRecommendation[] }>('/social/recommendations')
export const sendRecommendation = (entryId: string, recipientIds: string[], note: string) => apiRequest<{ id: string; sent: { recipientId: string; id: string }[]; skipped: { recipientId: string; reason: 'pending' | 'accepted' | 'done' }[] }>('/social/recommendations', { method: 'POST', body: JSON.stringify({ entryId, recipientIds, note }) })
export const loadNotifications = () => apiRequest<{ requests: FriendRequest[]; events: SocialEvent[] }>('/social/notifications')
export const loadReactions = (entryId: string) => apiRequest<ReactionSummary>(`/social/entries/${encodeURIComponent(entryId)}/reactions`)
export const setReaction = (entryId: string, kind: ReactionKind) => apiRequest<ReactionSummary>(`/social/entries/${encodeURIComponent(entryId)}/reaction`, { method: 'PUT', body: JSON.stringify({ kind }) })
export const removeReaction = (entryId: string) => apiRequest<void>(`/social/entries/${encodeURIComponent(entryId)}/reaction`, { method: 'DELETE' })
export const markNotificationsSeen = (scope: SeenScope) => apiRequest<void>('/social/notifications/seen', { method: 'POST', body: JSON.stringify({ scope }) })
export const acceptRecommendation = (id: string, withPhotos = true) => apiRequest<PlanResult>(`/social/recommendations/${path(id)}/accept`, { method: 'POST', body: JSON.stringify({ withPhotos }) })
/** Без черновика — когда своё впечатление уже есть. */
export const markRecommendationKnown = (id: string, draft?: EntryDraft & { useSourceCategory: boolean }) => apiRequest<{ id: string; created: boolean }>(`/social/recommendations/${path(id)}/known`, { method: 'POST', body: JSON.stringify(draft ?? {}) })
export const dismissRecommendation = (id: string) => apiRequest<void>(`/social/recommendations/${path(id)}`, { method: 'DELETE' })
export const saveCompanions = (entryId: string, companions: Companion[]) => apiRequest<{ companions: Companion[]; invitationsSent: number }>(`/social/entries/${path(entryId)}/companions`, { method: 'PUT', body: JSON.stringify({ companions }) })

export interface CompanionInvitation {
  id: string
  person: Person
  /** Запись отметившего; null, если её уже удалили. */
  entryId: string | null
  createdAt: string
  /** Главное фото записи отметившего; null — обложка категории. */
  cover: string | null
  work: Work & { venue: string | null; lectureFormat?: EntryDraft['lectureFormat'] | null; theatreGenre: EntryDraft['theatreGenre'] | null; month: string | null; date: string | null; dateStart: string | null }
}
export const loadCompanionInvitations = () => apiRequest<CompanionInvitation[]>('/social/companion-invitations')
export const acceptCompanionInvitation = (id: string, draft: EntryDraft, useSourceCategory: boolean) => apiRequest<{ id: string; created: boolean }>(`/social/companion-invitations/${path(id)}/accept`, { method: 'POST', body: JSON.stringify({ ...draft, useSourceCategory }) })
export const dismissCompanionInvitation = (id: string) => apiRequest<void>(`/social/companion-invitations/${path(id)}`, { method: 'DELETE' })
