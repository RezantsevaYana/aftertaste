-- Reactions on other people's entries: one per person, removed with the entry or the account.
CREATE TABLE "EntryReaction" (
    "entryId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ownerSeenAt" TIMESTAMP(3),

    CONSTRAINT "EntryReaction_pkey" PRIMARY KEY ("entryId","userId")
);

CREATE INDEX "EntryReaction_userId_idx" ON "EntryReaction"("userId");
CREATE INDEX "EntryReaction_createdAt_idx" ON "EntryReaction"("createdAt");

ALTER TABLE "EntryReaction" ADD CONSTRAINT "EntryReaction_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "Entry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EntryReaction" ADD CONSTRAINT "EntryReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
