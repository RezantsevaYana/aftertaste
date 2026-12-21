-- The recipient's own entry that answers an advice: the sender later sees its result and rating.
ALTER TABLE "Recommendation" ADD COLUMN "resultEntryId" TEXT;
ALTER TABLE "Recommendation" ADD CONSTRAINT "Recommendation_resultEntryId_fkey"
  FOREIGN KEY ("resultEntryId") REFERENCES "Entry"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Recommendation_resultEntryId_idx" ON "Recommendation"("resultEntryId");

-- Advice accepted before this migration is linked with the plan it created.
UPDATE "Recommendation" r SET "resultEntryId" = e."id"
FROM "Entry" e
WHERE r."kind" = 'recommendation' AND r."outcome" = 'accepted'
  AND e."userId" = r."recipientId" AND e."sourceUserId" = r."senderId"
  AND e."sourceKind" = 'recommendation' AND e."sourceEntryKey" = r."sourceKey";
-- Plans completed earlier get the right status without a new notification.
UPDATE "Recommendation" r SET "outcome" = 'completed', "senderSeenAt" = COALESCE(r."senderSeenAt", CURRENT_TIMESTAMP)
FROM "Entry" e
WHERE r."resultEntryId" = e."id" AND r."outcome" = 'accepted' AND e."status" = 'done';
