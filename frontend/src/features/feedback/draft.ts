import type { FeedbackKind } from '@/api/feedback'
import { createId } from '@/shared/lib/uuid'

export interface FeedbackDraft {
  id: string
  kind: FeedbackKind | ''
  text: string
  photos: string[]
}

export const createFeedbackDraft = (): FeedbackDraft => ({ id: createId(), kind: '', text: '', photos: [] })
