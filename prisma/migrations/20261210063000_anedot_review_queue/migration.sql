-- Durable queue for authenticated Anedot payments that cannot be posted safely.
CREATE TABLE "GivingAnedotReviewItem" (
    "id" TEXT NOT NULL,
    "anedotDonationId" TEXT NOT NULL,
    "intentId" TEXT,
    "userId" TEXT,
    "donorName" TEXT,
    "donorEmail" TEXT,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "intentFund" TEXT,
    "providerFund" TEXT,
    "intentAmount" DOUBLE PRECISION,
    "grossAmount" DOUBLE PRECISION,
    "netAmount" DOUBLE PRECISION,
    "feeAmount" DOUBLE PRECISION,
    "eventType" TEXT NOT NULL,
    "completedAt" TIMESTAMP(3),
    "windowState" TEXT,
    "alertedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GivingAnedotReviewItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GivingAnedotReviewItem_anedotDonationId_key" ON "GivingAnedotReviewItem"("anedotDonationId");
CREATE INDEX "GivingAnedotReviewItem_status_createdAt_idx" ON "GivingAnedotReviewItem"("status", "createdAt");
