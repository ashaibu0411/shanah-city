-- Verified processor fees and settlement amounts. Original gifts and fund allocations stay unchanged.
CREATE TABLE "GivingProcessorSettlement" (
    "id" TEXT NOT NULL,
    "givingRecordId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "contributionCents" INTEGER NOT NULL,
    "chargedCents" INTEGER,
    "donorCoveredFeeCents" INTEGER,
    "processorFeeCents" INTEGER,
    "churchAbsorbedFeeCents" INTEGER,
    "refundCents" INTEGER NOT NULL DEFAULT 0,
    "adjustmentCents" INTEGER NOT NULL DEFAULT 0,
    "netProceedsCents" INTEGER,
    "balanceStatus" TEXT,
    "payoutStatus" TEXT NOT NULL,
    "balanceTransactionId" TEXT,
    "payoutId" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'usd',
    "retrievedAt" TIMESTAMP(3) NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GivingProcessorSettlement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GivingProcessorSettlement_givingRecordId_key" ON "GivingProcessorSettlement"("givingRecordId");
CREATE INDEX "GivingProcessorSettlement_source_idx" ON "GivingProcessorSettlement"("source");
CREATE INDEX "GivingProcessorSettlement_balanceTransactionId_idx" ON "GivingProcessorSettlement"("balanceTransactionId");
