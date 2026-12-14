-- Additive. Rollback is DROP TABLE IF EXISTS "CouplePrayerPhoto";
-- Do not drop memories, notes, check-ins, journals, or goals.

CREATE TABLE IF NOT EXISTS "CouplePrayerPhoto" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "dataBase64" TEXT NOT NULL,
  CONSTRAINT "CouplePrayerPhoto_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CouplePrayerPhoto_coupleLinkId_idx" ON "CouplePrayerPhoto"("coupleLinkId");
