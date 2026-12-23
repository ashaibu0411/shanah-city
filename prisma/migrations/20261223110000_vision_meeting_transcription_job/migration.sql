-- Additive only. Existing meetings, recordings and approved notes are unchanged.
CREATE TABLE "VisionMeetingTranscriptionJob" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "checkpoint" JSONB NOT NULL,
    "completedRecordings" INTEGER NOT NULL DEFAULT 0,
    "totalRecordings" INTEGER NOT NULL,
    "completedParts" INTEGER NOT NULL DEFAULT 0,
    "readyForAnalysis" BOOLEAN NOT NULL DEFAULT false,
    "leaseToken" TEXT,
    "leaseAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "VisionMeetingTranscriptionJob_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "VisionMeetingTranscriptionJob_meetingId_key" ON "VisionMeetingTranscriptionJob"("meetingId");
CREATE INDEX "VisionMeetingTranscriptionJob_updatedAt_idx" ON "VisionMeetingTranscriptionJob"("updatedAt");
ALTER TABLE "VisionMeetingTranscriptionJob" ADD CONSTRAINT "VisionMeetingTranscriptionJob_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "VisionLeadershipMeeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;
