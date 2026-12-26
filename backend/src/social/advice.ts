import type { Prisma } from '@prisma/client';
import { pair } from './social-data.js';

// How an advice ended for the recipient. `accepted` is a plan, `completed` is a finished plan,
// `known` means the work had already been seen, read or heard before the advice.
export const positiveOutcomes = ['accepted', 'completed', 'known'];

type Client = Pick<
  Prisma.TransactionClient,
  'recommendation' | 'friendship'
>;

// A finished plan answers every advice that led to it, so each adviser gets a new event.
// Safe to repeat: advice that is already completed is not touched. Returns the completed ids.
export async function completeAdvice(
  client: Client,
  recipientId: string,
  entryId: string,
): Promise<string[]> {
  const rows = await client.recommendation.findMany({
    where: {
      recipientId,
      resultEntryId: entryId,
      kind: 'recommendation',
      outcome: 'accepted',
    },
    select: { id: true, senderId: true },
  });
  if (!rows.length) return [];
  const links = await client.friendship.findMany({
    where: {
      accepted: true,
      OR: rows.map((row) => pair(recipientId, row.senderId)),
    },
    select: { lowId: true, highId: true },
  });
  const friends = new Set(links.flatMap((link) => [link.lowId, link.highId]));
  const ids = rows
    .filter((row) => friends.has(row.senderId))
    .map((row) => row.id);
  if (ids.length)
    await client.recommendation.updateMany({
      where: { id: { in: ids }, outcome: 'accepted' },
      data: { outcome: 'completed', handledAt: new Date(), senderSeenAt: null },
    });
  return ids;
}
