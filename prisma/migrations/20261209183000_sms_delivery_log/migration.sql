CREATE TABLE "SmsDelivery" (
  "id" TEXT NOT NULL,
  "messageSid" TEXT,
  "phone" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "bodyPreview" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "errorCode" TEXT,
  "source" TEXT NOT NULL,
  "queuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sentAt" TIMESTAMP(3),
  "deliveredAt" TIMESTAMP(3),
  "failedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SmsDelivery_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SmsDelivery_messageSid_key" ON "SmsDelivery"("messageSid");
CREATE INDEX "SmsDelivery_phone_status_idx" ON "SmsDelivery"("phone", "status");
CREATE INDEX "SmsDelivery_queuedAt_idx" ON "SmsDelivery"("queuedAt");

CREATE TABLE "SmsWebhookReceipt" (
  "id" TEXT NOT NULL,
  "dedupeKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SmsWebhookReceipt_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SmsWebhookReceipt_dedupeKey_key" ON "SmsWebhookReceipt"("dedupeKey");
