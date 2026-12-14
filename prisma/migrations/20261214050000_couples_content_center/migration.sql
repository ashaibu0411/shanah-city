CREATE TABLE IF NOT EXISTS "CoupleHubContent" (
  "id" TEXT NOT NULL,
  "sourceKey" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "formatId" TEXT,
  "title" TEXT NOT NULL DEFAULT '',
  "prompt" TEXT NOT NULL,
  "bodyJson" TEXT NOT NULL DEFAULT '{}',
  "audience" TEXT NOT NULL DEFAULT 'couple',
  "status" TEXT NOT NULL DEFAULT 'draft',
  "publishAt" TIMESTAMP(3),
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleHubContent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoupleHubContent_sourceKey_key" ON "CoupleHubContent"("sourceKey");
CREATE INDEX IF NOT EXISTS "CoupleHubContent_status_category_idx" ON "CoupleHubContent"("status", "category");
CREATE INDEX IF NOT EXISTS "CoupleHubContent_formatId_status_idx" ON "CoupleHubContent"("formatId", "status");
CREATE INDEX IF NOT EXISTS "CoupleHubContent_kind_status_idx" ON "CoupleHubContent"("kind", "status");

CREATE TABLE IF NOT EXISTS "CoupleHubContentRevision" (
  "id" TEXT NOT NULL,
  "contentId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "prompt" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "bodyJson" TEXT NOT NULL DEFAULT '{}',
  "editedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleHubContentRevision_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CoupleHubContentRevision_contentId_revision_idx" ON "CoupleHubContentRevision"("contentId", "revision");

CREATE TABLE IF NOT EXISTS "CoupleDailyAssignment" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "dateKey" TEXT NOT NULL,
  "contentId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleDailyAssignment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoupleDailyAssignment_coupleLinkId_dateKey_key" ON "CoupleDailyAssignment"("coupleLinkId", "dateKey");

CREATE TABLE IF NOT EXISTS "CoupleDailyCompletion" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "dateKey" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleDailyCompletion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoupleDailyCompletion_coupleLinkId_dateKey_userId_key" ON "CoupleDailyCompletion"("coupleLinkId", "dateKey", "userId");

CREATE TABLE IF NOT EXISTS "CoupleDailyFavorite" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "contentId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleDailyFavorite_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoupleDailyFavorite_coupleLinkId_userId_contentId_key" ON "CoupleDailyFavorite"("coupleLinkId", "userId", "contentId");

CREATE TABLE IF NOT EXISTS "CoupleDailyReminder" (
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleDailyReminder_pkey" PRIMARY KEY ("coupleLinkId", "userId")
);

CREATE TABLE IF NOT EXISTS "CoupleIntimacyConsent" (
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "adultConfirmed" BOOLEAN NOT NULL DEFAULT false,
  "status" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleIntimacyConsent_pkey" PRIMARY KEY ("coupleLinkId", "userId")
);

CREATE TABLE IF NOT EXISTS "CoupleMarriageDevotionRead" (
  "coupleLinkId" TEXT NOT NULL,
  "contentId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleMarriageDevotionRead_pkey" PRIMARY KEY ("coupleLinkId", "contentId", "userId")
);
