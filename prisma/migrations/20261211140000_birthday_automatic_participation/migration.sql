ALTER TABLE "MemberBirthday" ADD COLUMN IF NOT EXISTS "privacyException" BOOLEAN NOT NULL DEFAULT false;

-- Keep an explicit "Keep my birthday private" choice. Do not treat the old unchecked opt-in as a request.
UPDATE "MemberBirthday"
SET "privacyException" = true
WHERE "celebrationPolicy" = 'chosen'
  AND "shareInCommunity" = false
  AND "isMinor" = false
  AND "privacyException" = false;
