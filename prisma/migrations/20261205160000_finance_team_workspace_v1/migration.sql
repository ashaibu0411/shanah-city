-- Additive finance workspace. Historical GivingRecord and FinanceWeeklySheet rows are kept.

ALTER TABLE "GivingRecord" ADD COLUMN IF NOT EXISTS "amountCents" INTEGER;

ALTER TABLE "FinanceWeeklySheet" ADD COLUMN IF NOT EXISTS "countedByUserId" TEXT;
ALTER TABLE "FinanceWeeklySheet" ADD COLUMN IF NOT EXISTS "countedByName" TEXT;
ALTER TABLE "FinanceWeeklySheet" ADD COLUMN IF NOT EXISTS "verifiedByUserId" TEXT;
ALTER TABLE "FinanceWeeklySheet" ADD COLUMN IF NOT EXISTS "verifiedByName" TEXT;
ALTER TABLE "FinanceWeeklySheet" ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3);
ALTER TABLE "FinanceWeeklySheet" ADD COLUMN IF NOT EXISTS "approvedBy" TEXT;
ALTER TABLE "FinanceWeeklySheet" ADD COLUMN IF NOT EXISTS "approvedByName" TEXT;
ALTER TABLE "FinanceWeeklySheet" ADD COLUMN IF NOT EXISTS "discrepancyNotes" TEXT;
ALTER TABLE "FinanceWeeklySheet" ADD COLUMN IF NOT EXISTS "reopenedAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "FinanceFund" (
  "key" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "restricted" BOOLEAN NOT NULL DEFAULT false,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "system" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinanceFund_pkey" PRIMARY KEY ("key")
);

CREATE TABLE IF NOT EXISTS "FinanceSetting" (
  "key" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinanceSetting_pkey" PRIMARY KEY ("key")
);

CREATE TABLE IF NOT EXISTS "FinanceContribution" (
  "id" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "donorKind" TEXT NOT NULL,
  "userId" TEXT,
  "donorName" TEXT NOT NULL,
  "donorEmail" TEXT,
  "donorPhone" TEXT,
  "amountCents" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "method" TEXT NOT NULL,
  "reference" TEXT,
  "givenOn" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "source" TEXT NOT NULL DEFAULT 'manual',
  "offPlatformIntentId" TEXT,
  "sheetId" TEXT,
  "serviceCountId" TEXT,
  "acknowledgmentPreference" TEXT NOT NULL DEFAULT 'auto',
  "notes" TEXT,
  "recordedBy" TEXT NOT NULL,
  "recordedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinanceContribution_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "FinanceContribution_idempotencyKey_key" ON "FinanceContribution"("idempotencyKey");
CREATE UNIQUE INDEX IF NOT EXISTS "FinanceContribution_offPlatformIntentId_key" ON "FinanceContribution"("offPlatformIntentId");
CREATE INDEX IF NOT EXISTS "FinanceContribution_givenOn_idx" ON "FinanceContribution"("givenOn");
CREATE INDEX IF NOT EXISTS "FinanceContribution_userId_idx" ON "FinanceContribution"("userId");
CREATE INDEX IF NOT EXISTS "FinanceContribution_status_idx" ON "FinanceContribution"("status");
CREATE INDEX IF NOT EXISTS "FinanceContribution_method_reference_idx" ON "FinanceContribution"("method", "reference");
CREATE INDEX IF NOT EXISTS "FinanceContribution_serviceCountId_idx" ON "FinanceContribution"("serviceCountId");

CREATE TABLE IF NOT EXISTS "FinanceContributionAllocation" (
  "id" TEXT NOT NULL,
  "contributionId" TEXT NOT NULL,
  "fundKey" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "givingRecordId" TEXT,
  CONSTRAINT "FinanceContributionAllocation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "FinanceContributionAllocation_givingRecordId_key" ON "FinanceContributionAllocation"("givingRecordId");
CREATE INDEX IF NOT EXISTS "FinanceContributionAllocation_contributionId_idx" ON "FinanceContributionAllocation"("contributionId");
CREATE INDEX IF NOT EXISTS "FinanceContributionAllocation_fundKey_idx" ON "FinanceContributionAllocation"("fundKey");

CREATE TABLE IF NOT EXISTS "FinanceAdjustment" (
  "id" TEXT NOT NULL,
  "contributionId" TEXT NOT NULL,
  "deltaCents" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinanceAdjustment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "FinanceAdjustment_contributionId_createdAt_idx" ON "FinanceAdjustment"("contributionId", "createdAt");

CREATE TABLE IF NOT EXISTS "FinanceServiceCount" (
  "id" TEXT NOT NULL,
  "sheetId" TEXT NOT NULL,
  "serviceDate" TEXT NOT NULL,
  "serviceKey" TEXT NOT NULL,
  "lines" JSONB NOT NULL,
  "denominations" JSONB,
  "countedByUserId" TEXT,
  "countedByName" TEXT,
  "verifiedByUserId" TEXT,
  "verifiedByName" TEXT,
  "notes" TEXT,
  "discrepancyNotes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "submittedAt" TIMESTAMP(3),
  "approvedAt" TIMESTAMP(3),
  "approvedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinanceServiceCount_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "FinanceServiceCount_sheetId_serviceDate_serviceKey_key" ON "FinanceServiceCount"("sheetId", "serviceDate", "serviceKey");
CREATE INDEX IF NOT EXISTS "FinanceServiceCount_serviceDate_idx" ON "FinanceServiceCount"("serviceDate");
CREATE INDEX IF NOT EXISTS "FinanceServiceCount_status_idx" ON "FinanceServiceCount"("status");

CREATE TABLE IF NOT EXISTS "FinanceAcknowledgment" (
  "id" TEXT NOT NULL,
  "contributionId" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "recipient" TEXT,
  "pushStatus" TEXT,
  "error" TEXT,
  "sentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinanceAcknowledgment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "FinanceAcknowledgment_idempotencyKey_key" ON "FinanceAcknowledgment"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "FinanceAcknowledgment_contributionId_idx" ON "FinanceAcknowledgment"("contributionId");
CREATE INDEX IF NOT EXISTS "FinanceAcknowledgment_status_idx" ON "FinanceAcknowledgment"("status");

CREATE TABLE IF NOT EXISTS "FinanceAuditEvent" (
  "id" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "before" JSONB,
  "after" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinanceAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "FinanceAuditEvent_entityType_entityId_idx" ON "FinanceAuditEvent"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "FinanceAuditEvent_createdAt_idx" ON "FinanceAuditEvent"("createdAt");

CREATE TABLE IF NOT EXISTS "FinanceExportLog" (
  "id" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "reportKind" TEXT NOT NULL,
  "format" TEXT NOT NULL,
  "rangeStart" TEXT,
  "rangeEnd" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinanceExportLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "FinanceExportLog_actorId_createdAt_idx" ON "FinanceExportLog"("actorId", "createdAt");

CREATE TABLE IF NOT EXISTS "FinanceStatementIssue" (
  "id" TEXT NOT NULL,
  "donorKey" TEXT NOT NULL,
  "donorName" TEXT NOT NULL,
  "rangeStart" TEXT NOT NULL,
  "rangeEnd" TEXT NOT NULL,
  "totalCents" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "issuedBy" TEXT,
  "issuedAt" TIMESTAMP(3),
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinanceStatementIssue_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "FinanceStatementIssue_donorKey_rangeStart_idx" ON "FinanceStatementIssue"("donorKey", "rangeStart");

ALTER TABLE "FinanceContributionAllocation" DROP CONSTRAINT IF EXISTS "FinanceContributionAllocation_contributionId_fkey";
ALTER TABLE "FinanceContributionAllocation" ADD CONSTRAINT "FinanceContributionAllocation_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "FinanceContribution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FinanceAdjustment" DROP CONSTRAINT IF EXISTS "FinanceAdjustment_contributionId_fkey";
ALTER TABLE "FinanceAdjustment" ADD CONSTRAINT "FinanceAdjustment_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "FinanceContribution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FinanceAcknowledgment" DROP CONSTRAINT IF EXISTS "FinanceAcknowledgment_contributionId_fkey";
ALTER TABLE "FinanceAcknowledgment" ADD CONSTRAINT "FinanceAcknowledgment_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "FinanceContribution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
