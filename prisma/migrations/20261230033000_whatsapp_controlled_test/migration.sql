CREATE TABLE IF NOT EXISTS "WhatsAppControlledTest" (
  "id" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "templateKey" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "actorUserId" TEXT NOT NULL,
  "preview" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "messageSid" TEXT,
  "errorCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WhatsAppControlledTest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WhatsAppControlledTest_idempotencyKey_key"
  ON "WhatsAppControlledTest"("idempotencyKey");

CREATE INDEX IF NOT EXISTS "WhatsAppControlledTest_templateKey_createdAt_idx"
  ON "WhatsAppControlledTest"("templateKey", "createdAt");

CREATE INDEX IF NOT EXISTS "WhatsAppControlledTest_messageSid_idx"
  ON "WhatsAppControlledTest"("messageSid");

DO $$ BEGIN
  ALTER TABLE "WhatsAppControlledTest"
    ADD CONSTRAINT "WhatsAppControlledTest_templateKey_fkey"
    FOREIGN KEY ("templateKey") REFERENCES "WhatsAppContentTemplate"("key") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
