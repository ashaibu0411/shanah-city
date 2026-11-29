CREATE TABLE "LiveStreamReminder" (
    "userId" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "claimedAt" TIMESTAMP(3),
    CONSTRAINT "LiveStreamReminder_pkey" PRIMARY KEY ("userId", "scheduleId")
);
CREATE INDEX "LiveStreamReminder_startsAt_idx" ON "LiveStreamReminder"("startsAt");
