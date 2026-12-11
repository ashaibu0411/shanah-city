ALTER TABLE "MemberBirthday" ADD COLUMN IF NOT EXISTS "celebrationPolicy" TEXT;

-- Existing saved choices stay as they are. A refusal or an opt-in is not rewritten.
UPDATE "MemberBirthday"
SET "celebrationPolicy" = 'preserved'
WHERE "celebrationPolicy" IS NULL;
