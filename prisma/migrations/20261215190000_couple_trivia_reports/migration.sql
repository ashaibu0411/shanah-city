-- Trivia member reports for progressive pastoral correction during live play.
-- Rollback: DROP TABLE IF EXISTS "CoupleTriviaReport";

CREATE TABLE IF NOT EXISTS "CoupleTriviaReport" (
  "id" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "roundId" TEXT,
  "reporterUserId" TEXT NOT NULL,
  "coupleLinkId" TEXT,
  "reason" TEXT NOT NULL,
  "details" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'open',
  "resolutionNote" TEXT NOT NULL DEFAULT '',
  "resolvedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleTriviaReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CoupleTriviaReport_status_createdAt_idx" ON "CoupleTriviaReport"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "CoupleTriviaReport_questionId_status_idx" ON "CoupleTriviaReport"("questionId", "status");

-- Question revision snapshots (preserve prior editorial versions; completed rounds stay intact).
CREATE TABLE IF NOT EXISTS "CoupleTriviaRevision" (
  "id" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "snapshot" TEXT NOT NULL,
  "editedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleTriviaRevision_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CoupleTriviaRevision_questionId_revision_idx" ON "CoupleTriviaRevision"("questionId", "revision");
