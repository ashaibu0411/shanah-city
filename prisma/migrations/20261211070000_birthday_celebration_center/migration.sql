ALTER TABLE "MemberBirthday" ADD COLUMN IF NOT EXISTS "shareInCommunity" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "MemberBirthday" ADD COLUMN IF NOT EXISTS "notifyInApp" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "MemberBirthday" ADD COLUMN IF NOT EXISTS "isMinor" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "MemberBirthday" ADD COLUMN IF NOT EXISTS "guardianConsent" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "MemberParishStanding" (
  "userId" TEXT NOT NULL,
  "standing" TEXT NOT NULL DEFAULT 'active',
  "updatedBy" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MemberParishStanding_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE IF NOT EXISTS "BirthdayMessageTemplate" (
  "id" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL,
  "updatedBy" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BirthdayMessageTemplate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "BirthdaySetting" (
  "key" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "updatedBy" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BirthdaySetting_pkey" PRIMARY KEY ("key")
);

CREATE TABLE IF NOT EXISTS "BirthdayCelebration" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "year" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "postId" TEXT,
  "templateId" TEXT,
  "reason" TEXT,
  "displayName" TEXT NOT NULL,
  "attemptedAt" TIMESTAMP(3),
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BirthdayCelebration_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BirthdayCelebration_userId_year_key" ON "BirthdayCelebration"("userId", "year");
CREATE INDEX IF NOT EXISTS "BirthdayCelebration_status_year_idx" ON "BirthdayCelebration"("status", "year");

CREATE TABLE IF NOT EXISTS "BirthdayAuditEvent" (
  "id" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "detail" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BirthdayAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "BirthdayAuditEvent_createdAt_idx" ON "BirthdayAuditEvent"("createdAt");

INSERT INTO "BirthdaySetting" ("key", "value", "updatedBy", "updatedAt")
VALUES
  ('feb29', 'march-1', 'system', CURRENT_TIMESTAMP),
  ('paused', 'false', 'system', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "BirthdayMessageTemplate" ("id", "body", "active", "sortOrder", "updatedBy", "updatedAt")
VALUES
  ('m01', 'May the Lord bless you and keep you, and give you peace in this new year of life.', true, 1, 'system', CURRENT_TIMESTAMP),
  ('m02', 'We thank God for your life and pray that His joy rests on you today.', true, 2, 'system', CURRENT_TIMESTAMP),
  ('m03', 'Grace and mercy go with you. The church family is glad you are here.', true, 3, 'system', CURRENT_TIMESTAMP),
  ('m04', 'May Christ be your strength and your song as we celebrate you.', true, 4, 'system', CURRENT_TIMESTAMP),
  ('m05', 'The Lord who began a good work in you will carry it on. Happy birthday.', true, 5, 'system', CURRENT_TIMESTAMP),
  ('m06', 'May your home be filled with the peace of God today.', true, 6, 'system', CURRENT_TIMESTAMP),
  ('m07', 'We celebrate the gift of your life and pray heaven''s kindness over you.', true, 7, 'system', CURRENT_TIMESTAMP),
  ('m08', 'May the love of Jesus be especially near on your birthday.', true, 8, 'system', CURRENT_TIMESTAMP),
  ('m09', 'Thank you for the way you bless this church. May God bless you in return.', true, 9, 'system', CURRENT_TIMESTAMP),
  ('m10', 'May this year of life draw you closer to the heart of the Father.', true, 10, 'system', CURRENT_TIMESTAMP),
  ('m11', 'The Lord is your light. May His face shine on you today.', true, 11, 'system', CURRENT_TIMESTAMP),
  ('m12', 'We rejoice with you and pray that hope and faith stay strong.', true, 12, 'system', CURRENT_TIMESTAMP),
  ('m13', 'May the faithfulness that has carried you meet you again today.', true, 13, 'system', CURRENT_TIMESTAMP),
  ('m14', 'You are a blessing in the house of the Lord. Happy birthday.', true, 14, 'system', CURRENT_TIMESTAMP),
  ('m15', 'May the Spirit comfort, guide, and gladden you on this special day.', true, 15, 'system', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
