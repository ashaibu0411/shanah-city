-- CreateTable
CREATE TABLE IF NOT EXISTS "MiracleWallRequest" (
    "id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "visibility" TEXT NOT NULL,
    "moderationStatus" TEXT NOT NULL DEFAULT 'pending',
    "submitterUserId" TEXT,
    "submitterName" TEXT,
    "submitterEmail" TEXT,
    "campusId" TEXT NOT NULL DEFAULT 'main',
    "prayingCount" INTEGER NOT NULL DEFAULT 0,
    "isAnswered" BOOLEAN NOT NULL DEFAULT false,
    "answeredAt" TIMESTAMP(3),
    "answeredNote" TEXT,
    "testimony" TEXT,
    "moderatedAt" TIMESTAMP(3),
    "moderatedById" TEXT,
    "moderatedByName" TEXT,
    "notifyAdminStatus" TEXT,
    "notifyAckStatus" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MiracleWallRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "MiracleWallPrayingReaction" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MiracleWallPrayingReaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MiracleWallRequest_moderationStatus_createdAt_idx" ON "MiracleWallRequest"("moderationStatus", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MiracleWallRequest_submitterUserId_createdAt_idx" ON "MiracleWallRequest"("submitterUserId", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MiracleWallRequest_isAnswered_moderationStatus_idx" ON "MiracleWallRequest"("isAnswered", "moderationStatus");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MiracleWallPrayingReaction_requestId_idx" ON "MiracleWallPrayingReaction"("requestId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MiracleWallPrayingReaction_userId_idx" ON "MiracleWallPrayingReaction"("userId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "MiracleWallPrayingReaction_requestId_userId_key" ON "MiracleWallPrayingReaction"("requestId", "userId");

-- AddForeignKey
ALTER TABLE "MiracleWallPrayingReaction" ADD CONSTRAINT "MiracleWallPrayingReaction_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "MiracleWallRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;