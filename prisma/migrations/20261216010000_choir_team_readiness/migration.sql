-- Team Readiness: extend preparation checklist + reminder dedupe/settings.
ALTER TABLE "ChoirPreparationChecklist" ADD COLUMN IF NOT EXISTS "needsAssistance" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ChoirPreparationChecklist" ADD COLUMN IF NOT EXISTS "assistanceNote" TEXT;
ALTER TABLE "ChoirPreparationChecklist" ADD COLUMN IF NOT EXISTS "assistanceFocus" TEXT;

CREATE INDEX IF NOT EXISTS "ChoirPreparationChecklist_planKey_idx" ON "ChoirPreparationChecklist"("planKey");

CREATE TABLE IF NOT EXISTS "ChoirPreparationReminderDelivery" (
    "id" TEXT NOT NULL,
    "planKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChoirPreparationReminderDelivery_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ChoirPreparationReminderDelivery_planKey_userId_kind_key"
  ON "ChoirPreparationReminderDelivery"("planKey", "userId", "kind");

CREATE INDEX IF NOT EXISTS "ChoirPreparationReminderDelivery_planKey_kind_idx"
  ON "ChoirPreparationReminderDelivery"("planKey", "kind");

CREATE TABLE IF NOT EXISTS "ChoirPreparationReminderSettings" (
    "groupId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "onPublish" BOOLEAN NOT NULL DEFAULT true,
    "hoursBeforeRehearsal" JSONB NOT NULL DEFAULT '[48, 24, 3]',
    "leadershipSummaryHoursBefore" INTEGER NOT NULL DEFAULT 2,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "ChoirPreparationReminderSettings_pkey" PRIMARY KEY ("groupId")
);
