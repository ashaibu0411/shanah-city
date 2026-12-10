-- AlterTable
ALTER TABLE "WhatsAppMessage" ADD COLUMN IF NOT EXISTS "errorCode" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WhatsAppMessage_messageSid_idx" ON "WhatsAppMessage"("messageSid");

-- CreateTable
CREATE TABLE IF NOT EXISTS "WhatsAppConversation" (
    "phone" TEXT NOT NULL,
    "contactName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "assignedTo" TEXT,
    "unreadCount" INTEGER NOT NULL DEFAULT 0,
    "lastInboundAt" TIMESTAMP(3),
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WhatsAppConversation_pkey" PRIMARY KEY ("phone")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WhatsAppConversation_status_lastMessageAt_idx" ON "WhatsAppConversation"("status", "lastMessageAt");

-- CreateTable
CREATE TABLE IF NOT EXISTS "KidsParentNotice" (
    "id" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "checkInId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "phoneLast4" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KidsParentNotice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "KidsParentNotice_idempotencyKey_key" ON "KidsParentNotice"("idempotencyKey");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "KidsParentNotice_checkInId_createdAt_idx" ON "KidsParentNotice"("checkInId", "createdAt");
