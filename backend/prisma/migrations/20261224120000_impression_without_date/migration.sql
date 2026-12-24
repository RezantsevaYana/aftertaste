-- Впечатление без даты («посмотрел, но не помню когда»): month может быть NULL,
-- но тогда нет и точного дня/периода. Оценка по-прежнему обязательна.
ALTER TABLE "Entry" DROP CONSTRAINT "Entry_status_fields_check";
ALTER TABLE "Entry" ADD CONSTRAINT "Entry_status_fields_check" CHECK (
  ("status" = 'done' AND "rating" IS NOT NULL AND "rating" BETWEEN 1 AND 10
    AND ("month" IS NOT NULL OR ("date" IS NULL AND "dateStart" IS NULL)))
  OR
  ("status" = 'plan' AND "rating" IS NULL AND "month" IS NULL AND "date" IS NULL AND "dateStart" IS NULL)
);
