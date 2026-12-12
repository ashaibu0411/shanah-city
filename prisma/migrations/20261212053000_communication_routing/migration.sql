-- CreateTable
CREATE TABLE IF NOT EXISTS "WhatsAppContentTemplate" (
    "key" TEXT NOT NULL,
    "ministry" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "samples" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "providerSid" TEXT,
    "rejectionReason" TEXT,
    "workflowEnabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppContentTemplate_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CommunicationPreference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "consentSource" TEXT,
    "consentedAt" TIMESTAMP(3),
    "withdrawnAt" TIMESTAMP(3),
    "scope" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommunicationPreference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CommunicationPreference_userId_purpose_channel_key" ON "CommunicationPreference"("userId", "purpose", "channel");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CommunicationPreference_userId_purpose_idx" ON "CommunicationPreference"("userId", "purpose");
