-- Additive Covenant Partners tables. Existing gifts and weekly sheets are not rewritten.

CREATE TABLE IF NOT EXISTS "CovenantPartnership" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "inviteName" TEXT NOT NULL,
  "inviteEmail" TEXT,
  "invitePhone" TEXT,
  "householdLabel" TEXT,
  "kind" TEXT NOT NULL DEFAULT 'individual',
  "status" TEXT NOT NULL DEFAULT 'active',
  "startDate" TEXT NOT NULL,
  "preferredDay" INTEGER NOT NULL DEFAULT 1,
  "notes" TEXT,
  "remindersPaused" BOOLEAN NOT NULL DEFAULT false,
  "followUp" BOOLEAN NOT NULL DEFAULT false,
  "followUpNote" TEXT,
  "communityOptIn" BOOLEAN NOT NULL DEFAULT false,
  "pushEnabled" BOOLEAN NOT NULL DEFAULT true,
  "emailEnabled" BOOLEAN NOT NULL DEFAULT true,
  "smsConsent" BOOLEAN NOT NULL DEFAULT false,
  "preferredChannel" TEXT NOT NULL DEFAULT 'push',
  "recurringStatus" TEXT NOT NULL DEFAULT 'none',
  "recurringProvider" TEXT,
  "reversalReview" BOOLEAN NOT NULL DEFAULT false,
  "createdBy" TEXT NOT NULL,
  "endedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CovenantPartnership_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CovenantCommitment" (
  "id" TEXT NOT NULL,
  "partnershipId" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "effectiveOn" TEXT NOT NULL,
  "note" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CovenantCommitment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CovenantAllocation" (
  "id" TEXT NOT NULL,
  "partnershipId" TEXT NOT NULL,
  "periodKey" TEXT NOT NULL,
  "givingRecordId" TEXT,
  "contributionId" TEXT,
  "amountCents" INTEGER NOT NULL,
  "source" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'applied',
  "allocatedBy" TEXT NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CovenantAllocation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CovenantMessage" (
  "id" TEXT NOT NULL,
  "partnershipId" TEXT,
  "kind" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "periodKey" TEXT,
  "status" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "recipient" TEXT,
  "error" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "scheduledFor" TIMESTAMP(3),
  "sentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CovenantMessage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CovenantTemplate" (
  "key" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "draftBody" TEXT,
  "approved" BOOLEAN NOT NULL DEFAULT true,
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CovenantTemplate_pkey" PRIMARY KEY ("key")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CovenantPartnership_one_active_user"
  ON "CovenantPartnership" ("userId")
  WHERE "status" = 'active' AND "userId" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "CovenantPartnership_one_active_email"
  ON "CovenantPartnership" (lower("inviteEmail"))
  WHERE "status" = 'active' AND "inviteEmail" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "CovenantPartnership_userId_status_idx" ON "CovenantPartnership" ("userId", "status");
CREATE INDEX IF NOT EXISTS "CovenantPartnership_status_idx" ON "CovenantPartnership" ("status");
CREATE INDEX IF NOT EXISTS "CovenantPartnership_inviteEmail_idx" ON "CovenantPartnership" ("inviteEmail");
CREATE INDEX IF NOT EXISTS "CovenantCommitment_partnershipId_effectiveOn_idx" ON "CovenantCommitment" ("partnershipId", "effectiveOn");
CREATE UNIQUE INDEX IF NOT EXISTS "CovenantAllocation_givingRecordId_key" ON "CovenantAllocation" ("givingRecordId");
CREATE UNIQUE INDEX IF NOT EXISTS "CovenantAllocation_contributionId_key" ON "CovenantAllocation" ("contributionId");
CREATE INDEX IF NOT EXISTS "CovenantAllocation_partnershipId_periodKey_idx" ON "CovenantAllocation" ("partnershipId", "periodKey");
CREATE INDEX IF NOT EXISTS "CovenantAllocation_status_idx" ON "CovenantAllocation" ("status");
CREATE UNIQUE INDEX IF NOT EXISTS "CovenantMessage_idempotencyKey_key" ON "CovenantMessage" ("idempotencyKey");
CREATE INDEX IF NOT EXISTS "CovenantMessage_partnershipId_periodKey_kind_idx" ON "CovenantMessage" ("partnershipId", "periodKey", "kind");
CREATE INDEX IF NOT EXISTS "CovenantMessage_status_idx" ON "CovenantMessage" ("status");

DO $$ BEGIN
  ALTER TABLE "CovenantCommitment" ADD CONSTRAINT "CovenantCommitment_partnershipId_fkey"
    FOREIGN KEY ("partnershipId") REFERENCES "CovenantPartnership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CovenantAllocation" ADD CONSTRAINT "CovenantAllocation_partnershipId_fkey"
    FOREIGN KEY ("partnershipId") REFERENCES "CovenantPartnership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CovenantMessage" ADD CONSTRAINT "CovenantMessage_partnershipId_fkey"
    FOREIGN KEY ("partnershipId") REFERENCES "CovenantPartnership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

INSERT INTO "FinanceSetting" ("key", "value", "updatedBy", "updatedAt")
VALUES
  ('covenant.automation', 'off', 'system', CURRENT_TIMESTAMP),
  ('covenant.defaultCents', '25000', 'system', CURRENT_TIMESTAMP),
  ('covenant.quietStart', '21', 'system', CURRENT_TIMESTAMP),
  ('covenant.quietEnd', '8', 'system', CURRENT_TIMESTAMP),
  ('covenant.cooldownHours', '72', 'system', CURRENT_TIMESTAMP),
  ('covenant.smsApproved', 'off', 'system', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
