CREATE TABLE "LegalAcceptance" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "documentKey" VARCHAR(30) NOT NULL,
  "documentVersion" VARCHAR(40) NOT NULL,
  "documentHash" VARCHAR(64) NOT NULL,
  "documentText" TEXT NOT NULL,
  "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "source" VARCHAR(30) NOT NULL,
  CONSTRAINT "LegalAcceptance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "LegalAcceptance_userId_documentKey_documentHash_key" ON "LegalAcceptance" ("userId", "documentKey", "documentHash");
-- Existing accounts deliberately receive no fabricated confirmations.
