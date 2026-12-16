-- Keep automated preparation reminders off until leadership explicitly enables them.
ALTER TABLE "ChoirPreparationReminderSettings"
  ALTER COLUMN "enabled" SET DEFAULT false;

ALTER TABLE "ChoirPreparationReminderSettings"
  ALTER COLUMN "onPublish" SET DEFAULT false;

UPDATE "ChoirPreparationReminderSettings"
SET "enabled" = false,
    "onPublish" = false,
    "updatedAt" = CURRENT_TIMESTAMP;
