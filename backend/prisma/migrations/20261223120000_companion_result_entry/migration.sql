-- Accepted «С кем» invitations now point to the joint impression, so the sender sees its rating.
-- Backfill earlier answers: the impression created from that invitation by its recipient.
UPDATE "Recommendation" r
SET "resultEntryId" = e.id
FROM "Entry" e
WHERE r.kind = 'companion'
  AND r.outcome = 'accepted'
  AND r."resultEntryId" IS NULL
  AND r."entryId" IS NOT NULL
  AND e."userId" = r."recipientId"
  AND e."sourceKind" = 'companion'
  AND e."sourceEntryKey" = r."entryId";
