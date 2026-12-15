-- Admin archive / restore / extend controls for fasting & prayer programs.
CREATE TABLE IF NOT EXISTS "PrayerFastingProgramControl" (
  "id" TEXT NOT NULL,
  "stateJson" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "updatedBy" TEXT,
  CONSTRAINT "PrayerFastingProgramControl_pkey" PRIMARY KEY ("id")
);
