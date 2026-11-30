CREATE TABLE "DevotionRecording" (
    "id" TEXT NOT NULL,
    "devotionId" TEXT,
    "contentHash" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "voice" TEXT,
    "speed" DOUBLE PRECISION,
    "assetKey" TEXT,
    "contentType" TEXT,
    "fileName" TEXT,
    "chapters" JSONB,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "attemptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DevotionRecording_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DevotionRecording_devotionId_createdAt_idx" ON "DevotionRecording"("devotionId", "createdAt");
CREATE INDEX "DevotionRecording_attemptedAt_idx" ON "DevotionRecording"("attemptedAt");
