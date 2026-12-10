ALTER TABLE "ChurchEvent" ADD COLUMN IF NOT EXISTS "featured" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ChurchEvent" ADD COLUMN IF NOT EXISTS "archived" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ChurchEvent" ADD COLUMN IF NOT EXISTS "presentation" JSONB;
ALTER TABLE "ChurchEvent" ADD COLUMN IF NOT EXISTS "outlookSnapshot" JSONB;

CREATE TABLE IF NOT EXISTS "WeeklyAnnouncement" (
  "id" TEXT NOT NULL,
  "weekStart" TEXT NOT NULL,
  "eventId" TEXT,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "flyerUrl" TEXT,
  "flyerOverride" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "pinned" BOOLEAN NOT NULL DEFAULT false,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "publishAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3),
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WeeklyAnnouncement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "WeeklyAnnouncement_weekStart_status_sortOrder_idx"
  ON "WeeklyAnnouncement"("weekStart", "status", "sortOrder");

CREATE TABLE IF NOT EXISTS "ContentAudit" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "detail" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ContentAudit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ContentAudit_kind_targetId_createdAt_idx"
  ON "ContentAudit"("kind", "targetId", "createdAt");

-- Update the existing Christmas event. Do not insert a second Hail the King row.
UPDATE "ChurchEvent"
SET
  "title" = 'Hail the King',
  "date" = 'December 19, 2026',
  "time" = '6:00 PM',
  "startsOn" = '2026-12-19',
  "featured" = true,
  "published" = true,
  "archived" = false,
  "artworkSquareUrl" = '/events/hail-the-king-2026.jpg',
  "artworkWideUrl" = '/events/hail-the-king-2026.jpg',
  "artworkBannerUrl" = '/events/hail-the-king-2026.jpg',
  "presentation" = jsonb_build_object(
    'eventName', 'Christmas at Shanah',
    'displayTitle', 'Hail the King',
    'theme', 'The Kingdom Has Come',
    'scripture', 'Isaiah 9:7 (NKJV)',
    'doorsOpen', '6:00 PM',
    'weekly', true,
    'scheduleOverrides', jsonb_build_object('title', true, 'date', true, 'time', true)
  ),
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'event-1795059358499';

INSERT INTO "WeeklyAnnouncement" (
  "id", "weekStart", "eventId", "title", "body", "flyerOverride", "sortOrder", "pinned", "status", "createdAt", "updatedAt"
)
SELECT
  'hail-the-king-2026-week',
  '2026-12-13',
  'event-1795059358499',
  'Hail the King',
  'Christmas at Shanah. The Kingdom Has Come. Doors open at 6:00 PM.',
  false,
  0,
  true,
  'published',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "ChurchEvent" WHERE "id" = 'event-1795059358499')
  AND NOT EXISTS (SELECT 1 FROM "WeeklyAnnouncement" WHERE "id" = 'hail-the-king-2026-week');
