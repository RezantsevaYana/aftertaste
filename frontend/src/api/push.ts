import { apiRequest } from '@/api/http'

/** Виды пушей — как вкладки «Уведомлений»: советы, «С кем», друзья. */
export interface PushPreferences {
  advice: boolean
  companions: boolean
  friends: boolean
}
export interface PushSettings {
  /** VAPID-ключ сервера; null — пуши на сервере не настроены. */
  publicKey: string | null
  preferences: PushPreferences
}

export const loadPushSettings = () => apiRequest<PushSettings>('/push')
export const savePushPreferences = (value: Partial<PushPreferences>) =>
  apiRequest<PushPreferences>('/push/preferences', { method: 'PUT', body: JSON.stringify(value) })
export const savePushSubscription = (subscription: PushSubscriptionJSON) =>
  apiRequest<void>('/push/subscription', { method: 'PUT', body: JSON.stringify(subscription) })
export const checkPushSubscription = (endpoint: string) =>
  apiRequest<{ subscribed: boolean }>('/push/subscription/check', { method: 'POST', body: JSON.stringify({ endpoint }) })
export const deletePushSubscription = (endpoint: string) =>
  apiRequest<void>('/push/subscription', { method: 'DELETE', body: JSON.stringify({ endpoint }) })
