-- Additive. Existing photograph bytes stay in dataBase64.
-- A saved crop that is not the old default (50, 40) becomes Fill Frame.
-- Untouched portraits become Fit Entire Photo so both faces stay visible.
-- Rollback: ALTER TABLE "CoupleSharedPortrait" DROP COLUMN IF EXISTS "displayMode";
--           ALTER TABLE "CoupleSharedPortrait" DROP COLUMN IF EXISTS "zoom";

ALTER TABLE "CoupleSharedPortrait" ADD COLUMN IF NOT EXISTS "zoom" DOUBLE PRECISION NOT NULL DEFAULT 1;
ALTER TABLE "CoupleSharedPortrait" ADD COLUMN IF NOT EXISTS "displayMode" TEXT NOT NULL DEFAULT 'fit';

UPDATE "CoupleSharedPortrait"
SET "displayMode" = 'fill'
WHERE "focalX" <> 50 OR "focalY" <> 40;
