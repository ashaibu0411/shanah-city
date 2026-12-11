-- Retry count for a celebration. Existing rows stay at zero. No birthday dates are changed.
ALTER TABLE "BirthdayCelebration" ADD COLUMN IF NOT EXISTS "attemptCount" INTEGER NOT NULL DEFAULT 0;
