-- Existing accounts keep their current entry point. Registration explicitly sets false.
ALTER TABLE "User" ADD COLUMN "onboardingCompleted" BOOLEAN NOT NULL DEFAULT true;
