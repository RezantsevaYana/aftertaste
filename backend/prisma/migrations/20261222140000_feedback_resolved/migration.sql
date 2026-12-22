-- Admin marks a feedback message as handled («Сделано»); NULL means it is still open.
ALTER TABLE "Feedback" ADD COLUMN "resolvedAt" TIMESTAMP(3);
