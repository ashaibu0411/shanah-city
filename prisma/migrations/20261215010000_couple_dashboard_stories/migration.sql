-- Additive. Rollback drops only dashboard layout and Our Love Stories tables, in this order:
-- DROP TABLE IF EXISTS "CoupleStoryAnniversaryOptIn";
-- DROP TABLE IF EXISTS "CoupleStorySpotlight";
-- DROP TABLE IF EXISTS "CoupleStoryReport";
-- DROP TABLE IF EXISTS "CoupleStoryReaction";
-- DROP TABLE IF EXISTS "CoupleStoryComment";
-- DROP TABLE IF EXISTS "CoupleStoryMedia";
-- DROP TABLE IF EXISTS "CoupleStoryApproval";
-- DROP TABLE IF EXISTS "CoupleStoryProfile";
-- DROP TABLE IF EXISTS "CoupleDashboardLayout";
-- Do not drop love notes, Love Studio, academy, calendars, memories, or notification preferences.

CREATE TABLE IF NOT EXISTS "CoupleDashboardLayout" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "orderJson" TEXT NOT NULL,
  "hiddenJson" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CoupleDashboardLayout_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoupleDashboardLayout_userId_key" ON "CoupleDashboardLayout"("userId");

CREATE TABLE IF NOT EXISTS "CoupleStoryProfile" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "version" INTEGER NOT NULL DEFAULT 1,
  "draftJson" TEXT NOT NULL,
  "liveJson" TEXT NOT NULL DEFAULT '',
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "publishedAt" TIMESTAMP(3),
  CONSTRAINT "CoupleStoryProfile_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoupleStoryProfile_coupleLinkId_key" ON "CoupleStoryProfile"("coupleLinkId");
CREATE INDEX IF NOT EXISTS "CoupleStoryProfile_status_idx" ON "CoupleStoryProfile"("status");

CREATE TABLE IF NOT EXISTS "CoupleStoryApproval" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "userId" TEXT NOT NULL,
  "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleStoryApproval_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoupleStoryApproval_profileId_version_userId_key" ON "CoupleStoryApproval"("profileId", "version", "userId");

CREATE TABLE IF NOT EXISTS "CoupleStoryMedia" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "ownerUserId" TEXT NOT NULL,
  "album" TEXT NOT NULL,
  "caption" TEXT NOT NULL DEFAULT '',
  "alt" TEXT NOT NULL DEFAULT '',
  "takenOn" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "contentType" TEXT NOT NULL,
  "dataBase64" TEXT NOT NULL,
  "byteSize" INTEGER NOT NULL,
  "peopleConsent" BOOLEAN NOT NULL DEFAULT false,
  "removed" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleStoryMedia_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CoupleStoryMedia_profileId_idx" ON "CoupleStoryMedia"("profileId");

CREATE TABLE IF NOT EXISTS "CoupleStoryComment" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'visible',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleStoryComment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CoupleStoryComment_profileId_status_idx" ON "CoupleStoryComment"("profileId", "status");

CREATE TABLE IF NOT EXISTS "CoupleStoryReaction" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleStoryReaction_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoupleStoryReaction_profileId_userId_kind_key" ON "CoupleStoryReaction"("profileId", "userId", "kind");

CREATE TABLE IF NOT EXISTS "CoupleStoryReport" (
  "id" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'open',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleStoryReport_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CoupleStoryReport_status_idx" ON "CoupleStoryReport"("status");

CREATE TABLE IF NOT EXISTS "CoupleStorySpotlight" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "intro" TEXT NOT NULL DEFAULT '',
  "testimony" TEXT NOT NULL DEFAULT '',
  "wisdom" TEXT NOT NULL DEFAULT '',
  "publishAt" TIMESTAMP(3),
  "acceptedJson" TEXT NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleStorySpotlight_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CoupleStorySpotlight_profileId_status_idx" ON "CoupleStorySpotlight"("profileId", "status");

CREATE TABLE IF NOT EXISTS "CoupleStoryAnniversaryOptIn" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "shareMonthDay" BOOLEAN NOT NULL DEFAULT false,
  "shareYear" BOOLEAN NOT NULL DEFAULT false,
  "shareDuration" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CoupleStoryAnniversaryOptIn_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoupleStoryAnniversaryOptIn_coupleLinkId_userId_key" ON "CoupleStoryAnniversaryOptIn"("coupleLinkId", "userId");
