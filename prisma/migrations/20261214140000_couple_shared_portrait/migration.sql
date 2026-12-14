-- Additive. Rollback is DROP TABLE IF EXISTS "CoupleSharedPortrait";
-- Do not drop memories, notes, check-ins, journals, goals, or prayer photographs.

CREATE TABLE IF NOT EXISTS "CoupleSharedPortrait" (
  "coupleLinkId" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "dataBase64" TEXT NOT NULL,
  "focalX" DOUBLE PRECISION NOT NULL DEFAULT 50,
  "focalY" DOUBLE PRECISION NOT NULL DEFAULT 40,
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CoupleSharedPortrait_pkey" PRIMARY KEY ("coupleLinkId")
);
