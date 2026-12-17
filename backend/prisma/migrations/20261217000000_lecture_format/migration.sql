-- Lectures: online or at a venue. Existing lectures keep NULL (format not specified).
CREATE TYPE "LectureFormat" AS ENUM ('online', 'offline');
ALTER TABLE "Entry" ADD COLUMN "lectureFormat" "LectureFormat";
