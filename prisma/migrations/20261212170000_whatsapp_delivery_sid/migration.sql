ALTER TABLE "FinanceAcknowledgment" ADD COLUMN IF NOT EXISTS "providerMessageSid" TEXT;
ALTER TABLE "KidsParentNotice" ADD COLUMN IF NOT EXISTS "providerMessageSid" TEXT;
CREATE INDEX IF NOT EXISTS "FinanceAcknowledgment_providerMessageSid_idx" ON "FinanceAcknowledgment"("providerMessageSid");
CREATE INDEX IF NOT EXISTS "KidsParentNotice_providerMessageSid_idx" ON "KidsParentNotice"("providerMessageSid");
