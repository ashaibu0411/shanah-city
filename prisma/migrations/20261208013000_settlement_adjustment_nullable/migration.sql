-- An unknown processor adjustment stays null. A stored zero would mean the processor confirmed zero.
ALTER TABLE "GivingProcessorSettlement" ALTER COLUMN "adjustmentCents" DROP NOT NULL;
ALTER TABLE "GivingProcessorSettlement" ALTER COLUMN "adjustmentCents" DROP DEFAULT;
