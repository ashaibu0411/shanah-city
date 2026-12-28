-- Additive ministry performance records; do not seed, alter or backfill existing vision plans.
CREATE TABLE "VisionPerformanceTarget" (
  "id" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "values" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "updatedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VisionPerformanceTarget_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "VisionPerformanceTarget_planId_key" ON "VisionPerformanceTarget"("planId");
ALTER TABLE "VisionPerformanceTarget" ADD CONSTRAINT "VisionPerformanceTarget_planId_fkey" FOREIGN KEY ("planId") REFERENCES "VisionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "VisionPerformanceReport" (
  "id" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "month" TEXT NOT NULL,
  "values" JSONB NOT NULL,
  "summary" TEXT NOT NULL DEFAULT '',
  "blockers" TEXT NOT NULL DEFAULT '',
  "nextSteps" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'draft',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "updatedById" TEXT NOT NULL,
  "submittedAt" TIMESTAMP(3),
  "reviewedAt" TIMESTAMP(3),
  "reviewedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VisionPerformanceReport_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "VisionPerformanceReport_planId_month_key" ON "VisionPerformanceReport"("planId", "month");
CREATE INDEX "VisionPerformanceReport_planId_status_idx" ON "VisionPerformanceReport"("planId", "status");
ALTER TABLE "VisionPerformanceReport" ADD CONSTRAINT "VisionPerformanceReport_planId_fkey" FOREIGN KEY ("planId") REFERENCES "VisionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
