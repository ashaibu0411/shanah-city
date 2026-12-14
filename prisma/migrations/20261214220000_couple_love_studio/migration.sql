-- Additive. Rollback drops only Love Studio tables, in this order:
-- DROP TABLE IF EXISTS "CoupleLoveStudioFavorite";
-- DROP TABLE IF EXISTS "CoupleLoveStudioMedia";
-- DROP TABLE IF EXISTS "CoupleLoveStudioDraft";
-- DROP TABLE IF EXISTS "CoupleLoveStudioCard";
-- DROP TABLE IF EXISTS "CoupleLoveStudioTemplate";
-- Do not drop love notes, academy rows, calendars, memories, or notification preferences.

CREATE TABLE IF NOT EXISTS "CoupleLoveStudioTemplate" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "layout" TEXT NOT NULL,
  "motif" TEXT NOT NULL,
  "paper" TEXT NOT NULL,
  "ink" TEXT NOT NULL,
  "accent" TEXT NOT NULL,
  "greeting" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "scriptureRef" TEXT,
  "scriptureText" TEXT,
  "closing" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'published',
  "sortOrder" INTEGER NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CoupleLoveStudioTemplate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoupleLoveStudioTemplate_slug_key" ON "CoupleLoveStudioTemplate"("slug");
CREATE INDEX IF NOT EXISTS "CoupleLoveStudioTemplate_status_category_sortOrder_idx" ON "CoupleLoveStudioTemplate"("status", "category", "sortOrder");

CREATE TABLE IF NOT EXISTS "CoupleLoveStudioCard" (
  "id" TEXT NOT NULL,
  "noteId" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "templateSlug" TEXT NOT NULL,
  "designJson" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleLoveStudioCard_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoupleLoveStudioCard_noteId_key" ON "CoupleLoveStudioCard"("noteId");
CREATE INDEX IF NOT EXISTS "CoupleLoveStudioCard_coupleLinkId_idx" ON "CoupleLoveStudioCard"("coupleLinkId");

CREATE TABLE IF NOT EXISTS "CoupleLoveStudioDraft" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "templateSlug" TEXT NOT NULL,
  "designJson" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CoupleLoveStudioDraft_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CoupleLoveStudioDraft_userId_coupleLinkId_idx" ON "CoupleLoveStudioDraft"("userId", "coupleLinkId");

CREATE TABLE IF NOT EXISTS "CoupleLoveStudioMedia" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "ownerUserId" TEXT NOT NULL,
  "noteId" TEXT,
  "kind" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "dataBase64" TEXT NOT NULL,
  "byteSize" INTEGER NOT NULL,
  "durationMs" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleLoveStudioMedia_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CoupleLoveStudioMedia_coupleLinkId_noteId_idx" ON "CoupleLoveStudioMedia"("coupleLinkId", "noteId");

CREATE TABLE IF NOT EXISTS "CoupleLoveStudioFavorite" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "templateSlug" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleLoveStudioFavorite_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoupleLoveStudioFavorite_userId_templateSlug_key" ON "CoupleLoveStudioFavorite"("userId", "templateSlug");
