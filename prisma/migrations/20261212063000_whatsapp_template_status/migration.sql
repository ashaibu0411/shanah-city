ALTER TABLE "WhatsAppContentTemplate" ADD COLUMN IF NOT EXISTS "lastSyncedAt" TIMESTAMP(3);
ALTER TABLE "WhatsAppContentTemplate" ADD COLUMN IF NOT EXISTS "testStatus" TEXT NOT NULL DEFAULT 'not_tested';
