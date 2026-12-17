-- Kids Q1 curriculum leader workflow durability (feedback + approval/publish status).
CREATE TABLE IF NOT EXISTS "KidsCurriculumReviewState" (
    "weekIndex" INTEGER NOT NULL,
    "roomIndex" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "approvedBy" TEXT,
    "approvedByName" TEXT,
    "approvedAt" TIMESTAMP(3),
    "publishedBy" TEXT,
    "publishedByName" TEXT,
    "publishedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KidsCurriculumReviewState_pkey" PRIMARY KEY ("weekIndex","roomIndex")
);

CREATE INDEX IF NOT EXISTS "KidsCurriculumReviewState_status_idx"
    ON "KidsCurriculumReviewState"("status");

CREATE TABLE IF NOT EXISTS "KidsCurriculumFeedback" (
    "id" TEXT NOT NULL,
    "weekIndex" INTEGER NOT NULL,
    "roomIndex" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KidsCurriculumFeedback_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "KidsCurriculumFeedback_weekIndex_roomIndex_idx"
    ON "KidsCurriculumFeedback"("weekIndex","roomIndex");

CREATE INDEX IF NOT EXISTS "KidsCurriculumFeedback_createdAt_idx"
    ON "KidsCurriculumFeedback"("createdAt");

