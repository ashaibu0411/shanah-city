-- CreateTable
CREATE TABLE IF NOT EXISTS "FormNotificationRule" (
    "formType" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "recipientGroupIds" JSONB NOT NULL DEFAULT '[]',
    "extraAdminEmails" JSONB NOT NULL DEFAULT '[]',
    "includeAllGroupMembers" BOOLEAN NOT NULL DEFAULT true,
    "emailEnabled" BOOLEAN NOT NULL DEFAULT true,
    "pushEnabled" BOOLEAN NOT NULL DEFAULT true,
    "inboxEnabled" BOOLEAN NOT NULL DEFAULT true,
    "submitterAckEnabled" BOOLEAN NOT NULL DEFAULT false,
    "unattendedReminderHours" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,
    "updatedByName" TEXT,

    CONSTRAINT "FormNotificationRule_pkey" PRIMARY KEY ("formType")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "FormNotificationDelivery" (
    "id" TEXT NOT NULL,
    "formType" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "recipientKey" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "providerId" TEXT,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FormNotificationDelivery_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "FormNotificationDelivery_idempotencyKey_key" ON "FormNotificationDelivery"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "FormNotificationDelivery_formType_submissionId_idx" ON "FormNotificationDelivery"("formType", "submissionId");
CREATE INDEX IF NOT EXISTS "FormNotificationDelivery_status_createdAt_idx" ON "FormNotificationDelivery"("status", "createdAt");