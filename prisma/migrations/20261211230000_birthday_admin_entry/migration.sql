ALTER TABLE "MemberBirthday" ADD COLUMN "informationSource" TEXT;

ALTER TABLE "BirthdayAuditEvent" ADD COLUMN "subjectUserId" TEXT;
ALTER TABLE "BirthdayAuditEvent" ADD COLUMN "previousValue" TEXT;
ALTER TABLE "BirthdayAuditEvent" ADD COLUMN "newValue" TEXT;
ALTER TABLE "BirthdayAuditEvent" ADD COLUMN "informationSource" TEXT;

CREATE INDEX "BirthdayAuditEvent_subjectUserId_idx" ON "BirthdayAuditEvent"("subjectUserId");
