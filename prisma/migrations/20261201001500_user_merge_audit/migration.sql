CREATE TABLE "UserMergeAudit" (
    "id" TEXT NOT NULL,
    "survivorUserId" TEXT NOT NULL,
    "mergedUserId" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "mergedEmail" TEXT NOT NULL,
    "mergedName" TEXT NOT NULL,
    "summary" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserMergeAudit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UserDuplicateDismissal" (
    "userIdA" TEXT NOT NULL,
    "userIdB" TEXT NOT NULL,
    "dismissedBy" TEXT NOT NULL,
    "dismissedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserDuplicateDismissal_pkey" PRIMARY KEY ("userIdA","userIdB")
);

CREATE INDEX "UserMergeAudit_survivorUserId_createdAt_idx" ON "UserMergeAudit"("survivorUserId", "createdAt");
CREATE INDEX "UserMergeAudit_mergedUserId_idx" ON "UserMergeAudit"("mergedUserId");

ALTER TABLE "UserMergeAudit" ADD CONSTRAINT "UserMergeAudit_survivorUserId_fkey" FOREIGN KEY ("survivorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UserMergeAudit" ADD CONSTRAINT "UserMergeAudit_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UserDuplicateDismissal" ADD CONSTRAINT "UserDuplicateDismissal_dismissedBy_fkey" FOREIGN KEY ("dismissedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;