-- Marriage Bible Trivia authored question bank and persisted rounds.
-- Rollback: DROP TABLE IF EXISTS "CoupleTriviaSeen"; DROP TABLE IF EXISTS "CoupleTriviaRound"; DROP TABLE IF EXISTS "CoupleTriviaQuestion";

CREATE TABLE IF NOT EXISTS "CoupleTriviaQuestion" (
  "id" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "difficulty" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "choicesJson" TEXT NOT NULL,
  "correctChoiceId" TEXT NOT NULL,
  "scriptureRef" TEXT NOT NULL,
  "translation" TEXT NOT NULL DEFAULT 'ESV paraphrase noted where used',
  "explanation" TEXT NOT NULL,
  "takeaway" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'review',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleTriviaQuestion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CoupleTriviaQuestion_status_category_idx" ON "CoupleTriviaQuestion"("status", "category");
CREATE INDEX IF NOT EXISTS "CoupleTriviaQuestion_status_difficulty_idx" ON "CoupleTriviaQuestion"("status", "difficulty");

CREATE TABLE IF NOT EXISTS "CoupleTriviaRound" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "hostUserId" TEXT NOT NULL,
  "partnerUserId" TEXT,
  "mode" TEXT NOT NULL DEFAULT 'alone',
  "size" INTEGER NOT NULL,
  "difficulty" TEXT,
  "category" TEXT,
  "questionIdsJson" TEXT NOT NULL DEFAULT '[]',
  "choiceOrderJson" TEXT NOT NULL DEFAULT '{}',
  "answersJson" TEXT NOT NULL DEFAULT '{}',
  "cursor" INTEGER NOT NULL DEFAULT 0,
  "score" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'active',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleTriviaRound_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CoupleTriviaRound_coupleLinkId_status_idx" ON "CoupleTriviaRound"("coupleLinkId", "status");
CREATE INDEX IF NOT EXISTS "CoupleTriviaRound_hostUserId_status_idx" ON "CoupleTriviaRound"("hostUserId", "status");

CREATE TABLE IF NOT EXISTS "CoupleTriviaSeen" (
  "coupleLinkId" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleTriviaSeen_pkey" PRIMARY KEY ("coupleLinkId", "questionId")
);
