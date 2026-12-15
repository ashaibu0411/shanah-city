-- Durable Shanah Worship announcements (replaces ephemeral JSON-on-disk for production).
CREATE TABLE IF NOT EXISTS "ChoirMinistryAnnouncement" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'general',
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "imagePath" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChoirMinistryAnnouncement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ChoirMinistryAnnouncement_groupId_createdAt_idx"
  ON "ChoirMinistryAnnouncement"("groupId", "createdAt");

CREATE INDEX IF NOT EXISTS "ChoirMinistryAnnouncement_groupId_pinned_idx"
  ON "ChoirMinistryAnnouncement"("groupId", "pinned");
