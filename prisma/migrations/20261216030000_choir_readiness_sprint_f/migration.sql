-- Sprint F: individual reminder switches + scheduler observability + overlap lease.
ALTER TABLE "ChoirPreparationReminderSettings" ADD COLUMN IF NOT EXISTS "remindAt48h" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ChoirPreparationReminderSettings" ADD COLUMN IF NOT EXISTS "remindAt24h" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ChoirPreparationReminderSettings" ADD COLUMN IF NOT EXISTS "remindAt3h" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ChoirPreparationReminderSettings" ADD COLUMN IF NOT EXISTS "leadershipSummaryEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ChoirPreparationReminderSettings" ADD COLUMN IF NOT EXISTS "lastSchedulerAt" TIMESTAMP(3);
ALTER TABLE "ChoirPreparationReminderSettings" ADD COLUMN IF NOT EXISTS "lastSchedulerResult" JSONB;

-- Keep automation off until explicit activation approval.
UPDATE "ChoirPreparationReminderSettings"
SET "enabled" = false,
    "onPublish" = false,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "enabled" IS DISTINCT FROM false OR "onPublish" IS DISTINCT FROM false;

CREATE TABLE IF NOT EXISTS "ChoirPreparationSchedulerLease" (
    "id" TEXT NOT NULL,
    "holder" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChoirPreparationSchedulerLease_pkey" PRIMARY KEY ("id")
);
