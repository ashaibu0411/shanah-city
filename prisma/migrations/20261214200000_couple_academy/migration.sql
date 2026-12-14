-- Additive. Rollback is the DROP statements at the bottom of this comment, in reverse order.
-- DROP TABLE IF EXISTS "CoupleAcademyCertificate";
-- DROP TABLE IF EXISTS "CoupleAcademyAssignment";
-- DROP TABLE IF EXISTS "CoupleAcademyReflection";
-- DROP TABLE IF EXISTS "CoupleAcademyProgress";
-- DROP TABLE IF EXISTS "CoupleAcademyLesson";
-- DROP TABLE IF EXISTS "CoupleAcademyCourse";
-- Do not drop love notes, calendars, memories, or notification preferences.

CREATE TABLE IF NOT EXISTS "CoupleAcademyCourse" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "featured" BOOLEAN NOT NULL DEFAULT false,
  "publishAt" TIMESTAMP(3),
  "certificateTitle" TEXT NOT NULL,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CoupleAcademyCourse_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CoupleAcademyCourse_slug_key" ON "CoupleAcademyCourse"("slug");
CREATE INDEX IF NOT EXISTS "CoupleAcademyCourse_status_sortOrder_idx" ON "CoupleAcademyCourse"("status", "sortOrder");

CREATE TABLE IF NOT EXISTS "CoupleAcademyLesson" (
  "id" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "scriptureRef" TEXT NOT NULL,
  "scriptureText" TEXT NOT NULL,
  "teaching" TEXT NOT NULL,
  "discussionJson" TEXT NOT NULL DEFAULT '[]',
  "reflectionPrompt" TEXT NOT NULL,
  "assignment" TEXT NOT NULL,
  "prayersJson" TEXT NOT NULL DEFAULT '[]',
  "videoUrl" TEXT,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CoupleAcademyLesson_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CoupleAcademyLesson_courseId_slug_key" ON "CoupleAcademyLesson"("courseId", "slug");
CREATE INDEX IF NOT EXISTS "CoupleAcademyLesson_courseId_sortOrder_idx" ON "CoupleAcademyLesson"("courseId", "sortOrder");

CREATE TABLE IF NOT EXISTS "CoupleAcademyProgress" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "lessonId" TEXT NOT NULL,
  "completedAt" TIMESTAMP(3),
  "saved" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CoupleAcademyProgress_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CoupleAcademyProgress_userId_lessonId_key" ON "CoupleAcademyProgress"("userId", "lessonId");
CREATE INDEX IF NOT EXISTS "CoupleAcademyProgress_coupleLinkId_idx" ON "CoupleAcademyProgress"("coupleLinkId");

CREATE TABLE IF NOT EXISTS "CoupleAcademyReflection" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "lessonId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CoupleAcademyReflection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CoupleAcademyReflection_userId_lessonId_key" ON "CoupleAcademyReflection"("userId", "lessonId");

CREATE TABLE IF NOT EXISTS "CoupleAcademyAssignment" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "lessonId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "shared" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CoupleAcademyAssignment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CoupleAcademyAssignment_userId_lessonId_key" ON "CoupleAcademyAssignment"("userId", "lessonId");
CREATE INDEX IF NOT EXISTS "CoupleAcademyAssignment_coupleLinkId_lessonId_idx" ON "CoupleAcademyAssignment"("coupleLinkId", "lessonId");

CREATE TABLE IF NOT EXISTS "CoupleAcademyCertificate" (
  "id" TEXT NOT NULL,
  "coupleLinkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "holderName" TEXT NOT NULL,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoupleAcademyCertificate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CoupleAcademyCertificate_userId_courseId_key" ON "CoupleAcademyCertificate"("userId", "courseId");
