ALTER TABLE "VisionLeadershipMeeting"
  ADD COLUMN "sourcePlatform" TEXT NOT NULL DEFAULT 'native',
  ADD COLUMN "sourceFormat" TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN "sourceLabel" TEXT NOT NULL DEFAULT '';

