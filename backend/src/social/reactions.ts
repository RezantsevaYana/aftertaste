// Reactions on someone else's entry. One per person; it can be changed or removed.
// Labels live on the frontend (entities/entry/model/reactions.ts) and must list the same keys.
export const reactionKinds = ['like', 'fire', 'laugh'] as const;
export type ReactionKind = (typeof reactionKinds)[number];
export const isReactionKind = (value: unknown): value is ReactionKind =>
  typeof value === 'string' &&
  (reactionKinds as readonly string[]).includes(value);
export const emptyReactionCounts = () =>
  Object.fromEntries(reactionKinds.map((kind) => [kind, 0])) as Record<
    ReactionKind,
    number
  >;
