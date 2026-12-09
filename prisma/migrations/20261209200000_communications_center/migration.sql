ALTER TABLE "SmsDelivery" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "SmsDelivery_idempotencyKey_key" ON "SmsDelivery"("idempotencyKey");

CREATE TABLE IF NOT EXISTS "CommunicationTemplate" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CommunicationTemplate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CommunicationTemplate_key_key" ON "CommunicationTemplate"("key");

CREATE TABLE IF NOT EXISTS "CommunicationCampaign" (
  "id" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "preview" TEXT NOT NULL,
  "channels" JSONB NOT NULL,
  "audienceKey" TEXT NOT NULL,
  "audienceSummary" JSONB NOT NULL,
  "status" TEXT NOT NULL,
  "scheduledFor" TIMESTAMP(3),
  "createdBy" TEXT NOT NULL,
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CommunicationCampaign_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CommunicationCampaign_idempotencyKey_key" ON "CommunicationCampaign"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "CommunicationCampaign_status_scheduledFor_idx" ON "CommunicationCampaign"("status", "scheduledFor");

CREATE TABLE IF NOT EXISTS "CommunicationSetting" (
  "key" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CommunicationSetting_pkey" PRIMARY KEY ("key")
);
