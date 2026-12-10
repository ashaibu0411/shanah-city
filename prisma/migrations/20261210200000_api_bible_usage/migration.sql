CREATE TABLE "BibleApiUsageMonth" (
    "monthKey" TEXT NOT NULL,
    "requestCount" INTEGER NOT NULL DEFAULT 0,
    "warned75At" TIMESTAMP(3),
    "warned90At" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BibleApiUsageMonth_pkey" PRIMARY KEY ("monthKey")
);

CREATE TABLE "BiblePassageCache" (
    "cacheKey" TEXT NOT NULL,
    "translationId" TEXT NOT NULL,
    "passageId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "verses" JSONB NOT NULL,
    "copyright" TEXT NOT NULL,
    "bibleId" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BiblePassageCache_pkey" PRIMARY KEY ("cacheKey")
);

CREATE TABLE "BibleApiEdition" (
    "abbreviation" TEXT NOT NULL,
    "bibleId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "copyright" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BibleApiEdition_pkey" PRIMARY KEY ("abbreviation")
);
