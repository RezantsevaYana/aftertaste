CREATE TYPE "RecommendationKind" AS ENUM ('recommendation', 'companion');
ALTER TABLE "Recommendation" ADD COLUMN "kind" "RecommendationKind" NOT NULL DEFAULT 'recommendation';
CREATE INDEX "Recommendation_recipientId_kind_handledAt_createdAt_idx" ON "Recommendation" ("recipientId", "kind", "handledAt", "createdAt");
