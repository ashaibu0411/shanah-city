CREATE TABLE "WorshipPersonalNote" (
  "id" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "title" TEXT NOT NULL DEFAULT '',
  "content" TEXT NOT NULL DEFAULT '',
  "category" TEXT NOT NULL DEFAULT 'general',
  "contextType" TEXT NOT NULL DEFAULT 'general',
  "contextId" TEXT,
  "archivedAt" TIMESTAMP(3),
  "pinnedAt" TIMESTAMP(3),
  "favorite" BOOLEAN NOT NULL DEFAULT false,
  "attachmentIds" JSONB NOT NULL DEFAULT '[]',
  "sharedWith" JSONB NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorshipPersonalNote_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "WorshipPersonalNote_ownerId_updatedAt_idx" ON "WorshipPersonalNote"("ownerId", "updatedAt");
CREATE INDEX "WorshipPersonalNote_ownerId_category_updatedAt_idx" ON "WorshipPersonalNote"("ownerId", "category", "updatedAt");
CREATE INDEX "WorshipPersonalNote_ownerId_contextType_contextId_idx" ON "WorshipPersonalNote"("ownerId", "contextType", "contextId");
