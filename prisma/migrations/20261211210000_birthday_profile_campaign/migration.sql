CREATE TABLE "BirthdayProfileNotice" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "reason" TEXT,
    "pushSent" INTEGER NOT NULL DEFAULT 0,
    "inboxRecorded" BOOLEAN NOT NULL DEFAULT false,
    "dueAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BirthdayProfileNotice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BirthdayProfileNotice_userId_kind_key" ON "BirthdayProfileNotice"("userId", "kind");

CREATE INDEX "BirthdayProfileNotice_kind_status_dueAt_idx" ON "BirthdayProfileNotice"("kind", "status", "dueAt");
