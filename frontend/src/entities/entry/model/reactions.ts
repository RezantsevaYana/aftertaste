// Реакции на чужую запись: одна от человека, её можно сменить или снять.
// Ключи совпадают с backend/src/social/reactions.ts.
export const reactionKinds = ['like', 'fire', 'laugh'] as const
export type ReactionKind = (typeof reactionKinds)[number]
/** Подписи — для экранного диктора, подсказок и текстов уведомлений; на плашке только иконка. */
export const reactionLabels: Record<ReactionKind, string> = {
  like: 'Нравится',
  fire: 'Огонь',
  laugh: 'Смешно',
}
export const reactionIcons: Record<ReactionKind, string> = {
  like: 'lucide:thumbs-up',
  fire: 'lucide:flame',
  laugh: 'lucide:laugh',
}
