import type { Prisma } from '@prisma/client';

// Removes an account and everything it owns. Shared by the admin panel and self-service deletion.
// Callers lock the user row first; returns the number of the account's deleted entries.
export async function deleteUserData(tx: Prisma.TransactionClient, id: string) {
  const entries = await tx.entry.deleteMany({ where: { userId: id } });
  // Other people's copies stay. The link to the profile is removed, but the copy still says
  // it came from advice or a joint experience: the card then shows "аккаунт удалён".
  await tx.entry.updateMany({
    where: { sourceUserId: id },
    data: { sourceUserId: null, sourceEntryKey: null },
  });
  // Linked companions are JSON snapshots, so their profile reference needs explicit cleanup.
  await tx.$executeRaw`
    UPDATE "Entry" e SET companions = (
      SELECT COALESCE(jsonb_agg(CASE WHEN item->>'userId' = ${id}
        THEN jsonb_build_object('userId', NULL, 'name', 'Пользователь удалён')
        ELSE item END ORDER BY position), '[]'::jsonb)
      FROM jsonb_array_elements(e.companions) WITH ORDINALITY AS companion(item, position)
    ) WHERE e.companions @> ${JSON.stringify([{ userId: id }])}::jsonb
  `;
  // Sessions, resets, categories, friendships, follows and recommendations cascade.
  await tx.user.delete({ where: { id } });
  return entries.count;
}
