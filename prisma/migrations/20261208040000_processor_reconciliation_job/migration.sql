-- Durable queue for automatic processor reconciliation. Does not change contributions.
CREATE TABLE "ProcessorReconciliationJob" (
  "id" TEXT NOT NULL,
  "givingRecordId" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "attempt" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProcessorReconciliationJob_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProcessorReconciliationJob_givingRecordId_key" ON "ProcessorReconciliationJob"("givingRecordId");
CREATE INDEX "ProcessorReconciliationJob_status_nextAttemptAt_idx" ON "ProcessorReconciliationJob"("status", "nextAttemptAt");
