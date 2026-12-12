CREATE TABLE IF NOT EXISTS "WhatsAppTemplateRejectionEvidence" (
  "id" TEXT NOT NULL,
  "templateKey" TEXT NOT NULL,
  "providerSid" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "httpStatus" INTEGER NOT NULL,
  "payload" JSONB NOT NULL,
  "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WhatsAppTemplateRejectionEvidence_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "WhatsAppTemplateRejectionEvidence_templateKey_capturedAt_idx"
  ON "WhatsAppTemplateRejectionEvidence"("templateKey", "capturedAt");

DO $$ BEGIN
  ALTER TABLE "WhatsAppTemplateRejectionEvidence"
    ADD CONSTRAINT "WhatsAppTemplateRejectionEvidence_templateKey_fkey"
    FOREIGN KEY ("templateKey") REFERENCES "WhatsAppContentTemplate"("key") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
