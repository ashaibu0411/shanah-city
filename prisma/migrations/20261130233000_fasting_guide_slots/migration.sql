ALTER TABLE "FastingGuideNotification" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'morning_guide';
ALTER TABLE "FastingGuideNotification" DROP CONSTRAINT "FastingGuideNotification_pkey";
ALTER TABLE "FastingGuideNotification" ADD CONSTRAINT "FastingGuideNotification_pkey" PRIMARY KEY ("day", "kind");

CREATE TABLE "FastingGuideReminderSlot" (
    "kind" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedBy" TEXT,
    CONSTRAINT "FastingGuideReminderSlot_pkey" PRIMARY KEY ("kind")
);

INSERT INTO "FastingGuideReminderSlot" ("kind", "enabled", "updatedAt")
VALUES
  ('morning_guide', true, CURRENT_TIMESTAMP),
  ('prayer_6pm', true, CURRENT_TIMESTAMP),
  ('prayer_8pm', true, CURRENT_TIMESTAMP);