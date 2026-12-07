-- Worship attendance is separate from FrontLiners VolunteerCheckIn rows.
CREATE TABLE "ServiceAttendance" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "serviceKey" TEXT NOT NULL,
    "serviceDateKey" TEXT NOT NULL,
    "checkedInAt" TIMESTAMP(3) NOT NULL,
    "distanceMeters" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ServiceAttendance_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ServiceAttendance_userId_serviceDateKey_serviceKey_key" ON "ServiceAttendance"("userId", "serviceDateKey", "serviceKey");
CREATE INDEX "ServiceAttendance_serviceDateKey_idx" ON "ServiceAttendance"("serviceDateKey");

CREATE TABLE "ServiceAttendanceDiagnostic" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "serviceDateKey" TEXT NOT NULL,
    "serviceKey" TEXT,
    "reason" TEXT NOT NULL,
    "distanceMeters" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceAttendanceDiagnostic_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ServiceAttendanceDiagnostic_serviceDateKey_updatedAt_idx" ON "ServiceAttendanceDiagnostic"("serviceDateKey", "updatedAt");
CREATE INDEX "ServiceAttendanceDiagnostic_userId_updatedAt_idx" ON "ServiceAttendanceDiagnostic"("userId", "updatedAt");
