-- Additive. Rollback is DROP TABLE IF EXISTS "CoupleNotifyPreference";
-- Existing church notification preferences, inbox rows, and subscriptions stay in place.

CREATE TABLE IF NOT EXISTS "CoupleNotifyPreference" (
  "userId" TEXT NOT NULL,
  "devicePush" BOOLEAN NOT NULL DEFAULT true,
  "categoriesJson" TEXT NOT NULL DEFAULT '{}',
  "quietEnabled" BOOLEAN NOT NULL DEFAULT false,
  "quietStart" TEXT NOT NULL DEFAULT '22:00',
  "quietEnd" TEXT NOT NULL DEFAULT '07:00',
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CoupleNotifyPreference_pkey" PRIMARY KEY ("userId")
);

CREATE INDEX IF NOT EXISTS "CoupleNotifyDiagnostic_recipientUserId_createdAt_idx"
ON "CoupleNotifyDiagnostic" ("recipientUserId", "createdAt");
