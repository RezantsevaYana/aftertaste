import { apiRequest } from '@/api/http'

export type FeedbackKind = 'bug' | 'idea'

/** Повтор безопасен: сервер узнаёт уже сохранённое сообщение по `id`. */
export const sendFeedback = (message: { id: string; kind: FeedbackKind; text: string; photos: string[] }) =>
  apiRequest<void>('/feedback', { method: 'POST', body: JSON.stringify(message), retry: true })
