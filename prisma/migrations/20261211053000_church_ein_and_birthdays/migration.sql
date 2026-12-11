ALTER TABLE "FinanceStatementIssue" ADD COLUMN IF NOT EXISTS "identitySnapshot" TEXT;

INSERT INTO "FinanceSetting" ("key", "value", "updatedBy", "updatedAt")
VALUES ('church.ein', '82-4763392', 'system', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

CREATE TABLE IF NOT EXISTS "MemberBirthday" (
  "userId" TEXT NOT NULL,
  "month" INTEGER NOT NULL,
  "day" INTEGER NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MemberBirthday_pkey" PRIMARY KEY ("userId")
);
