-- Search visibility: existing accounts stay discoverable, as before.
ALTER TABLE "User" ADD COLUMN "searchable" BOOLEAN NOT NULL DEFAULT true;

-- Friendship acceptance becomes an event for the person who sent the request.
ALTER TABLE "Friendship" ADD COLUMN "acceptedAt" TIMESTAMP(3), ADD COLUMN "requesterSeenAt" TIMESTAMP(3);
UPDATE "Friendship" SET "acceptedAt" = "createdAt", "requesterSeenAt" = CURRENT_TIMESTAMP WHERE "accepted" = true;

-- The sender sees what happened to a recommendation or a companion invitation.
ALTER TABLE "Recommendation" ADD COLUMN "outcome" VARCHAR(20), ADD COLUMN "senderSeenAt" TIMESTAMP(3);
-- History before this migration: an accepted advice left a plan with the same source in the recipient's collection.
UPDATE "Recommendation" r SET "outcome" = CASE WHEN EXISTS (
    SELECT 1 FROM "Entry" e
    WHERE e."userId" = r."recipientId" AND e."sourceUserId" = r."senderId"
      AND e."sourceEntryKey" = COALESCE(r."entryId", r."sourceKey")
      AND e."sourceKind" IN ('recommendation', 'companion')
  ) THEN 'accepted' ELSE 'closed' END
WHERE r."handledAt" IS NOT NULL;
-- Old outcomes are not announced as new events.
UPDATE "Recommendation" SET "senderSeenAt" = CURRENT_TIMESTAMP WHERE "handledAt" IS NOT NULL;

CREATE INDEX "Recommendation_senderId_outcome_senderSeenAt_idx" ON "Recommendation"("senderId", "outcome", "senderSeenAt");
