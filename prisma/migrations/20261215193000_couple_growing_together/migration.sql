-- Growing Together (spiritual growth). Rollback: drop tables in reverse order.
-- Neon snapshot before apply: snap-long-firefly-auumv2xj

CREATE TABLE IF NOT EXISTS "CoupleGrowingSeriesDay" (
  "id" TEXT NOT NULL,
  "seriesId" TEXT NOT NULL,
  "day" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "scriptureRef" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "marriageApplication" TEXT NOT NULL,
  "prayerPointsJson" TEXT NOT NULL,
  "declaration" TEXT NOT NULL,
  "furtherStudyJson" TEXT NOT NULL,
  "discussionQuestion" TEXT NOT NULL,
  "assignment" TEXT NOT NULL,
  "published" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleGrowingSeriesDay_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CoupleGrowingSeriesDay_seriesId_day_key" ON "CoupleGrowingSeriesDay"("seriesId", "day");
CREATE INDEX IF NOT EXISTS "CoupleGrowingSeriesDay_seriesId_published_day_idx" ON "CoupleGrowingSeriesDay"("seriesId", "published", "day");

CREATE TABLE IF NOT EXISTS "CoupleGrowingDayProgress" (
  "coupleLinkId" TEXT NOT NULL,
  "dayId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "completedAt" TIMESTAMP(3),
  "bookmarked" BOOLEAN NOT NULL DEFAULT false,
  "favorite" BOOLEAN NOT NULL DEFAULT false,
  "invitedPartnerAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleGrowingDayProgress_pkey" PRIMARY KEY ("coupleLinkId", "dayId", "userId")
);

CREATE INDEX IF NOT EXISTS "CoupleGrowingDayProgress_coupleLinkId_userId_idx" ON "CoupleGrowingDayProgress"("coupleLinkId", "userId");

CREATE TABLE IF NOT EXISTS "CouplePrayerPrayConfirm" (
  "id" TEXT NOT NULL,
  "entryId" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "prayedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CouplePrayerPrayConfirm_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CouplePrayerPrayConfirm_entryId_userId_key" ON "CouplePrayerPrayConfirm"("entryId", "userId");
CREATE INDEX IF NOT EXISTS "CouplePrayerPrayConfirm_coupleLinkId_prayedAt_idx" ON "CouplePrayerPrayConfirm"("coupleLinkId", "prayedAt");

CREATE TABLE IF NOT EXISTS "CouplePrayerAltarPrefs" (
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "scheduledTime" TEXT,
  "reminderEnabled" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CouplePrayerAltarPrefs_pkey" PRIMARY KEY ("coupleLinkId", "userId")
);

CREATE TABLE IF NOT EXISTS "CoupleScriptureFavorite" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "translation" TEXT NOT NULL DEFAULT 'ESV',
  "note" TEXT NOT NULL DEFAULT '',
  "shared" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleScriptureFavorite_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CoupleScriptureFavorite_coupleLinkId_userId_idx" ON "CoupleScriptureFavorite"("coupleLinkId", "userId");

CREATE TABLE IF NOT EXISTS "CoupleScriptureReflection" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "translation" TEXT NOT NULL DEFAULT 'ESV',
  "body" TEXT NOT NULL,
  "shared" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleScriptureReflection_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CoupleScriptureReflection_coupleLinkId_userId_idx" ON "CoupleScriptureReflection"("coupleLinkId", "userId");

CREATE TABLE IF NOT EXISTS "CoupleScripturePlanProgress" (
  "coupleLinkId" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "cursor" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleScripturePlanProgress_pkey" PRIMARY KEY ("coupleLinkId", "planId", "userId")
);

CREATE TABLE IF NOT EXISTS "CoupleSpiritualTestimony" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "createdBy" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "dateKey" TEXT NOT NULL,
  "privacy" TEXT NOT NULL DEFAULT 'personal',
  "favorite" BOOLEAN NOT NULL DEFAULT false,
  "photoKey" TEXT,
  "sourcePrayerId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleSpiritualTestimony_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CoupleSpiritualTestimony_coupleLinkId_dateKey_idx" ON "CoupleSpiritualTestimony"("coupleLinkId", "dateKey");
CREATE INDEX IF NOT EXISTS "CoupleSpiritualTestimony_coupleLinkId_privacy_idx" ON "CoupleSpiritualTestimony"("coupleLinkId", "privacy");
