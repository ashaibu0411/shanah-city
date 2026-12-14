ALTER TABLE "CoupleCalendarEvent" ADD COLUMN IF NOT EXISTS "recurrenceEnd" TIMESTAMP(3);
ALTER TABLE "CoupleCalendarEvent" ADD COLUMN IF NOT EXISTS "customInterval" INTEGER;
ALTER TABLE "CoupleCalendarEvent" ADD COLUMN IF NOT EXISTS "customUnit" TEXT;
ALTER TABLE "CoupleCalendarEvent" ADD COLUMN IF NOT EXISTS "reminderMinutes" TEXT;
ALTER TABLE "CoupleCalendarEvent" ADD COLUMN IF NOT EXISTS "seriesId" TEXT;
ALTER TABLE "CoupleCalendarEvent" ADD COLUMN IF NOT EXISTS "occurrenceKey" TEXT;
ALTER TABLE "CoupleCalendarEvent" ADD COLUMN IF NOT EXISTS "cancelled" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "CoupleCalendarEvent_seriesId_idx" ON "CoupleCalendarEvent"("seriesId");

ALTER TABLE "CoupleLoveNote" ADD COLUMN IF NOT EXISTS "replyToId" TEXT;
ALTER TABLE "CoupleLoveNote" ADD COLUMN IF NOT EXISTS "scheduledFor" TIMESTAMP(3);
ALTER TABLE "CoupleLoveNote" ADD COLUMN IF NOT EXISTS "deliveredAt" TIMESTAMP(3);
ALTER TABLE "CoupleLoveNote" ADD COLUMN IF NOT EXISTS "reactionsJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "CoupleLoveNote" ADD COLUMN IF NOT EXISTS "favoriteUserIds" TEXT NOT NULL DEFAULT '[]';

CREATE INDEX IF NOT EXISTS "CoupleLoveNote_scheduledFor_idx" ON "CoupleLoveNote"("scheduledFor");

CREATE TABLE IF NOT EXISTS "CoupleNotifyDiagnostic" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "recipientUserId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "dedupeKey" TEXT NOT NULL,
  "pushEnabled" BOOLEAN NOT NULL,
  "hasWebSubscription" BOOLEAN NOT NULL,
  "hasNativeToken" BOOLEAN NOT NULL,
  "attempted" BOOLEAN NOT NULL,
  "providerStatus" TEXT NOT NULL,
  "href" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleNotifyDiagnostic_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CoupleNotifyDiagnostic_coupleLinkId_createdAt_idx"
  ON "CoupleNotifyDiagnostic"("coupleLinkId", "createdAt");
