-- Review visibility for categories without their own setting. New accounts share reviews
-- (with friends, or with everyone while profiles are open); existing accounts stay private.
ALTER TABLE "User" ADD COLUMN "reviewDefault" "ReviewVisibility" NOT NULL DEFAULT 'friends';
UPDATE "User" SET "reviewDefault" = 'private';
