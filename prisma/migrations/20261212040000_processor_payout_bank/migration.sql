-- Processor payouts and verified bank deposits. These tables never create or change a contribution.
CREATE TABLE IF NOT EXISTS "ProcessorPayout" (
  "id" TEXT NOT NULL,
  "processor" TEXT NOT NULL,
  "payoutKey" TEXT NOT NULL,
  "transferId" TEXT,
  "payoutDate" TEXT NOT NULL,
  "bankLabel" TEXT,
  "status" TEXT NOT NULL,
  "payoutType" TEXT NOT NULL,
  "direction" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "source" TEXT NOT NULL,
  "importedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProcessorPayout_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ProcessorPayout_processor_payoutKey_payoutType_key" ON "ProcessorPayout"("processor", "payoutKey", "payoutType");
CREATE INDEX IF NOT EXISTS "ProcessorPayout_payoutDate_idx" ON "ProcessorPayout"("payoutDate");
CREATE INDEX IF NOT EXISTS "ProcessorPayout_processor_status_idx" ON "ProcessorPayout"("processor", "status");

CREATE TABLE IF NOT EXISTS "ProcessorPayoutLine" (
  "id" TEXT NOT NULL,
  "payoutId" TEXT NOT NULL,
  "givingRecordId" TEXT,
  "donationId" TEXT NOT NULL,
  "grossCents" INTEGER,
  "donorFeeCents" INTEGER,
  "processorFeeCents" INTEGER,
  "refundCents" INTEGER,
  "adjustmentCents" INTEGER,
  "netCents" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProcessorPayoutLine_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ProcessorPayoutLine_payoutId_donationId_key" ON "ProcessorPayoutLine"("payoutId", "donationId");
CREATE INDEX IF NOT EXISTS "ProcessorPayoutLine_donationId_idx" ON "ProcessorPayoutLine"("donationId");
CREATE INDEX IF NOT EXISTS "ProcessorPayoutLine_givingRecordId_idx" ON "ProcessorPayoutLine"("givingRecordId");

CREATE TABLE IF NOT EXISTS "BankDeposit" (
  "id" TEXT NOT NULL,
  "depositDate" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "reference" TEXT NOT NULL,
  "description" TEXT,
  "evidenceNote" TEXT,
  "discrepancyNote" TEXT,
  "recordedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BankDeposit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BankDeposit_depositDate_amountCents_reference_key" ON "BankDeposit"("depositDate", "amountCents", "reference");
CREATE INDEX IF NOT EXISTS "BankDeposit_depositDate_idx" ON "BankDeposit"("depositDate");

CREATE TABLE IF NOT EXISTS "BankDepositAllocation" (
  "id" TEXT NOT NULL,
  "depositId" TEXT NOT NULL,
  "payoutId" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'applied',
  "note" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BankDepositAllocation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BankDepositAllocation_depositId_payoutId_key" ON "BankDepositAllocation"("depositId", "payoutId");
CREATE INDEX IF NOT EXISTS "BankDepositAllocation_payoutId_status_idx" ON "BankDepositAllocation"("payoutId", "status");

DO $$ BEGIN
  ALTER TABLE "ProcessorPayoutLine" ADD CONSTRAINT "ProcessorPayoutLine_payoutId_fkey" FOREIGN KEY ("payoutId") REFERENCES "ProcessorPayout"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "BankDepositAllocation" ADD CONSTRAINT "BankDepositAllocation_depositId_fkey" FOREIGN KEY ("depositId") REFERENCES "BankDeposit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "BankDepositAllocation" ADD CONSTRAINT "BankDepositAllocation_payoutId_fkey" FOREIGN KEY ("payoutId") REFERENCES "ProcessorPayout"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
