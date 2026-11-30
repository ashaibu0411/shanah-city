ALTER TABLE "GuestSubmission" ADD COLUMN IF NOT EXISTS "adminEmailId" TEXT;
ALTER TABLE "GuestSubmission" ADD COLUMN IF NOT EXISTS "adminEmailStatus" TEXT;
ALTER TABLE "GuestSubmission" ADD COLUMN IF NOT EXISTS "ackEmailId" TEXT;
ALTER TABLE "GuestSubmission" ADD COLUMN IF NOT EXISTS "ackEmailStatus" TEXT;