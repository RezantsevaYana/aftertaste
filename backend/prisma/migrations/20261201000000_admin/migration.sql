CREATE TYPE "UserRole" AS ENUM ('user', 'admin');
ALTER TABLE "User" ADD COLUMN "role" "UserRole" NOT NULL DEFAULT 'user', ADD COLUMN "blockedAt" TIMESTAMP(3);
CREATE TABLE "BuiltInCategory" (
  "key" VARCHAR(30) PRIMARY KEY,
  "name" VARCHAR(60) NOT NULL,
  "icon" VARCHAR(80) NOT NULL,
  "defaultEnabled" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "BuiltInCategory" ("key", "name", "icon", "defaultEnabled", "sortOrder") VALUES
('book','Книги','lucide:book-open',true,10),
('film','Фильмы','lucide:film',true,20),
('series','Сериалы','lucide:tv',true,30),
('theatre','Спектакли','lucide:drama',true,40),
('music','Музыка','lucide:disc-3',true,50),
('exhibition','Выставки и музеи','lucide:image',true,60),
('concert','Концерты','lucide:ticket',true,70),
('podcast','Подкасты','lucide:mic',false,80),
('lecture','Лекции','lucide:graduation-cap',false,90);
-- Freeze existing users' effective defaults. Future admin changes affect new
-- registrations, never override preferences or hide existing collections.
INSERT INTO "CategorySetting" ("userId", "categoryKey", "enabled", "reviewVisibility")
SELECT u.id, c.key, c."defaultEnabled", 'private'::"ReviewVisibility" FROM "User" u CROSS JOIN "BuiltInCategory" c
ON CONFLICT ("userId", "categoryKey") DO NOTHING;
CREATE TABLE "AdminAuditLog" (
  "id" TEXT PRIMARY KEY,
  "actorId" TEXT,
  "action" VARCHAR(50) NOT NULL,
  "targetType" VARCHAR(30) NOT NULL,
  "targetId" VARCHAR(200) NOT NULL,
  "before" JSONB,
  "after" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminAuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "AdminAuditLog_createdAt_id_idx" ON "AdminAuditLog" ("createdAt", "id");
