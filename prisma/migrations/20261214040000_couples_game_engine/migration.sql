CREATE TABLE IF NOT EXISTS "CoupleGameSession" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "formatId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "hostUserId" TEXT NOT NULL,
  "contentIds" TEXT NOT NULL DEFAULT '[]',
  "cursor" INTEGER NOT NULL DEFAULT 0,
  "publicPick" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleGameSession_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CoupleGameSession_coupleLinkId_status_idx"
  ON "CoupleGameSession"("coupleLinkId", "status");

CREATE TABLE IF NOT EXISTS "CoupleGameAnswer" (
  "id" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "contentId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "text" TEXT NOT NULL DEFAULT '',
  "choiceId" TEXT,
  "squares" TEXT NOT NULL DEFAULT '[]',
  "revealConsent" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleGameAnswer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CoupleGameAnswer_sessionId_contentId_userId_key"
  ON "CoupleGameAnswer"("sessionId", "contentId", "userId");
CREATE INDEX IF NOT EXISTS "CoupleGameAnswer_sessionId_idx" ON "CoupleGameAnswer"("sessionId");

CREATE TABLE IF NOT EXISTS "CoupleGameSeen" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "contentId" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleGameSeen_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CoupleGameSeen_coupleLinkId_contentId_key"
  ON "CoupleGameSeen"("coupleLinkId", "contentId");

CREATE TABLE IF NOT EXISTS "CoupleGameFavorite" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "formatId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleGameFavorite_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CoupleGameFavorite_coupleLinkId_userId_formatId_key"
  ON "CoupleGameFavorite"("coupleLinkId", "userId", "formatId");

CREATE TABLE IF NOT EXISTS "CoupleGameMood" (
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "mood" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleGameMood_pkey" PRIMARY KEY ("coupleLinkId", "userId")
);
