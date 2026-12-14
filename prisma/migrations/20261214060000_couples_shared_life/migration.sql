CREATE TABLE IF NOT EXISTS "CoupleMemory" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "createdBy" TEXT NOT NULL,
  "updatedBy" TEXT,
  "kind" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "caption" TEXT NOT NULL DEFAULT '',
  "dateKey" TEXT,
  "location" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleMemory_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CoupleMemory_coupleLinkId_dateKey_idx" ON "CoupleMemory"("coupleLinkId", "dateKey");

CREATE TABLE IF NOT EXISTS "CoupleMemoryMedia" (
  "id" TEXT NOT NULL,
  "memoryId" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "dataBase64" TEXT NOT NULL,
  CONSTRAINT "CoupleMemoryMedia_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CoupleMemoryMedia_memoryId_idx" ON "CoupleMemoryMedia"("memoryId");

CREATE TABLE IF NOT EXISTS "CoupleMemoryFavorite" (
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "memoryId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleMemoryFavorite_pkey" PRIMARY KEY ("coupleLinkId", "userId", "memoryId")
);

CREATE TABLE IF NOT EXISTS "CoupleAnniversaryReminder" (
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "memoryId" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleAnniversaryReminder_pkey" PRIMARY KEY ("coupleLinkId", "userId", "memoryId")
);

CREATE TABLE IF NOT EXISTS "CoupleGratitudeEntry" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "dateKey" TEXT NOT NULL,
  "privacy" TEXT NOT NULL DEFAULT 'personal',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleGratitudeEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CoupleGratitudeEntry_coupleLinkId_dateKey_idx" ON "CoupleGratitudeEntry"("coupleLinkId", "dateKey");

CREATE TABLE IF NOT EXISTS "CoupleLoveLanguageProfile" (
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "words" TEXT NOT NULL DEFAULT '',
  "shareWithSpouse" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleLoveLanguageProfile_pkey" PRIMARY KEY ("coupleLinkId", "userId")
);

CREATE TABLE IF NOT EXISTS "CoupleGoalShare" (
  "goalId" TEXT NOT NULL,
  "visibility" TEXT NOT NULL DEFAULT 'personal',
  "requestedBy" TEXT,
  "consentedBy" TEXT,
  "notes" TEXT NOT NULL DEFAULT '',
  "reminder" BOOLEAN NOT NULL DEFAULT false,
  "completedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleGoalShare_pkey" PRIMARY KEY ("goalId")
);

CREATE TABLE IF NOT EXISTS "CoupleDatePlanExtra" (
  "planId" TEXT NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "favorite" BOOLEAN NOT NULL DEFAULT false,
  "memoryId" TEXT,
  "contentId" TEXT,
  CONSTRAINT "CoupleDatePlanExtra_pkey" PRIMARY KEY ("planId")
);

CREATE TABLE IF NOT EXISTS "CoupleDevotionReview" (
  "contentId" TEXT NOT NULL,
  "scriptureOk" BOOLEAN NOT NULL DEFAULT false,
  "writingOk" BOOLEAN NOT NULL DEFAULT false,
  "prayerOk" BOOLEAN NOT NULL DEFAULT false,
  "pastoralOk" BOOLEAN NOT NULL DEFAULT false,
  "notes" TEXT NOT NULL DEFAULT '',
  "reviewerId" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleDevotionReview_pkey" PRIMARY KEY ("contentId")
);
