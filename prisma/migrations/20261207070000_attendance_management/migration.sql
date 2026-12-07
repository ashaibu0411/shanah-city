-- Existing attendance rows stay location-verified. FrontLiners rows are untouched.
ALTER TABLE "ServiceAttendance" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'geofence';
ALTER TABLE "ServiceAttendance" ADD COLUMN "recordedByUserId" TEXT;
ALTER TABLE "ServiceAttendance" ADD COLUMN "manualReason" TEXT;

ALTER TABLE "ChurchEvent" ADD COLUMN "attendanceEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ChurchEvent" ADD COLUMN "attendanceOpenTime" TEXT;
ALTER TABLE "ChurchEvent" ADD COLUMN "attendanceCloseTime" TEXT;

CREATE TABLE "AttendanceServiceSetting" (
  "key" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "weekday" INTEGER NOT NULL,
  "startMinutes" INTEGER NOT NULL,
  "endMinutes" INTEGER NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "updatedBy" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AttendanceServiceSetting_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "AttendanceSession" (
  "id" TEXT NOT NULL,
  "serviceKey" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "dateKey" TEXT NOT NULL,
  "opensAt" TIMESTAMP(3) NOT NULL,
  "closesAt" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL,
  "eventId" TEXT,
  "source" TEXT NOT NULL,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AttendanceSession_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AttendanceSession_dateKey_status_idx" ON "AttendanceSession"("dateKey", "status");
CREATE INDEX "AttendanceSession_serviceKey_closesAt_idx" ON "AttendanceSession"("serviceKey", "closesAt");

CREATE TABLE "AttendanceAuditEvent" (
  "id" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AttendanceAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AttendanceAuditEvent_createdAt_idx" ON "AttendanceAuditEvent"("createdAt");
