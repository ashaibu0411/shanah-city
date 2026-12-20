CREATE TABLE "VisionMeetingRecording" (
  "id" TEXT NOT NULL,
  "meetingId" TEXT NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'upload',
  "fileName" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "byteLength" INTEGER NOT NULL,
  "durationSeconds" INTEGER,
  "storageRef" TEXT NOT NULL,
  "consentConfirmedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VisionMeetingRecording_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VisionMeetingTranscriptDraft" (
  "id" TEXT NOT NULL,
  "meetingId" TEXT NOT NULL,
  "sourceRecordingId" TEXT,
  "provider" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "transcriptText" TEXT NOT NULL,
  "minutesMarkdown" TEXT NOT NULL,
  "extractedJson" JSONB,
  "createdById" TEXT NOT NULL,
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VisionMeetingTranscriptDraft_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "VisionMeetingRecording_meetingId_createdAt_idx" ON "VisionMeetingRecording"("meetingId", "createdAt");
CREATE INDEX "VisionMeetingTranscriptDraft_meetingId_createdAt_idx" ON "VisionMeetingTranscriptDraft"("meetingId", "createdAt");
CREATE INDEX "VisionMeetingTranscriptDraft_status_createdAt_idx" ON "VisionMeetingTranscriptDraft"("status", "createdAt");

ALTER TABLE "VisionMeetingRecording"
  ADD CONSTRAINT "VisionMeetingRecording_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "VisionLeadershipMeeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "VisionMeetingTranscriptDraft"
  ADD CONSTRAINT "VisionMeetingTranscriptDraft_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "VisionLeadershipMeeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "VisionMeetingTranscriptDraft"
  ADD CONSTRAINT "VisionMeetingTranscriptDraft_sourceRecordingId_fkey" FOREIGN KEY ("sourceRecordingId") REFERENCES "VisionMeetingRecording"("id") ON DELETE SET NULL ON UPDATE CASCADE;
