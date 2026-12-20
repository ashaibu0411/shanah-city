-- Vision leadership workspace platform extensions

ALTER TABLE "VisionLeadershipMeeting"
  ADD COLUMN "ministryKey" TEXT NOT NULL DEFAULT 'churchwide',
  ADD COLUMN "participants" JSONB,
  ADD COLUMN "recordingStatus" TEXT NOT NULL DEFAULT 'not_recorded',
  ADD COLUMN "transcriptStatus" TEXT NOT NULL DEFAULT 'draft',
  ADD COLUMN "minutesStatus" TEXT NOT NULL DEFAULT 'draft',
  ADD COLUMN "approvedById" TEXT,
  ADD COLUMN "approvedAt" TIMESTAMP(3),
  ADD COLUMN "releasedAt" TIMESTAMP(3);

ALTER TABLE "VisionMeetingActionDraft"
  ADD COLUMN "status" TEXT NOT NULL DEFAULT 'draft',
  ADD COLUMN "priority" TEXT NOT NULL DEFAULT 'medium',
  ADD COLUMN "approvedById" TEXT,
  ADD COLUMN "approvedAt" TIMESTAMP(3),
  ADD COLUMN "releasedAt" TIMESTAMP(3);

CREATE TABLE "VisionWorkspaceObjective" (
  "id" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "priority" TEXT NOT NULL DEFAULT 'medium',
  "status" TEXT NOT NULL DEFAULT 'planned',
  "targetQuarter" TEXT,
  "dueOn" TEXT,
  "progressPercent" INTEGER NOT NULL DEFAULT 0,
  "ownerId" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VisionWorkspaceObjective_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VisionWorkspaceQuarterReport" (
  "id" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "quarter" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "growthNotes" TEXT NOT NULL DEFAULT '',
  "blockers" TEXT NOT NULL DEFAULT '',
  "nextSteps" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'draft',
  "submittedById" TEXT NOT NULL,
  "submittedAt" TIMESTAMP(3),
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VisionWorkspaceQuarterReport_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VisionWorkspaceSupportRequest" (
  "id" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "requesterId" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'pastoral-support',
  "priority" TEXT NOT NULL DEFAULT 'normal',
  "summary" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  "confidential" BOOLEAN NOT NULL DEFAULT false,
  "neededBy" TEXT,
  "status" TEXT NOT NULL DEFAULT 'open',
  "resolvedById" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VisionWorkspaceSupportRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "VisionLeadershipMeeting_ministryKey_meetingOn_idx" ON "VisionLeadershipMeeting"("ministryKey", "meetingOn");
CREATE INDEX "VisionMeetingActionDraft_planId_status_dueOn_idx" ON "VisionMeetingActionDraft"("planId", "status", "dueOn");
CREATE INDEX "VisionWorkspaceObjective_planId_status_priority_idx" ON "VisionWorkspaceObjective"("planId", "status", "priority");
CREATE INDEX "VisionWorkspaceQuarterReport_planId_status_idx" ON "VisionWorkspaceQuarterReport"("planId", "status");
CREATE UNIQUE INDEX "VisionWorkspaceQuarterReport_planId_quarter_key" ON "VisionWorkspaceQuarterReport"("planId", "quarter");
CREATE INDEX "VisionWorkspaceSupportRequest_planId_status_priority_idx" ON "VisionWorkspaceSupportRequest"("planId", "status", "priority");
CREATE INDEX "VisionWorkspaceSupportRequest_requesterId_status_idx" ON "VisionWorkspaceSupportRequest"("requesterId", "status");

ALTER TABLE "VisionWorkspaceObjective"
  ADD CONSTRAINT "VisionWorkspaceObjective_planId_fkey" FOREIGN KEY ("planId") REFERENCES "VisionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "VisionWorkspaceQuarterReport"
  ADD CONSTRAINT "VisionWorkspaceQuarterReport_planId_fkey" FOREIGN KEY ("planId") REFERENCES "VisionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "VisionWorkspaceSupportRequest"
  ADD CONSTRAINT "VisionWorkspaceSupportRequest_planId_fkey" FOREIGN KEY ("planId") REFERENCES "VisionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
