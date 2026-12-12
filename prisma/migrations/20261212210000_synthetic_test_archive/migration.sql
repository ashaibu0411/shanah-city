CREATE TABLE IF NOT EXISTS "SyntheticTestArchive" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "email" TEXT,
  "summary" JSONB NOT NULL,
  "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SyntheticTestArchive_pkey" PRIMARY KEY ("id")
);
