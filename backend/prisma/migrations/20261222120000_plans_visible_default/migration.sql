-- New accounts show their plans to friends; existing accounts keep their choice.
ALTER TABLE "User" ALTER COLUMN "plansVisible" SET DEFAULT true;
