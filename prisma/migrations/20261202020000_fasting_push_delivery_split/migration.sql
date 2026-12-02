-- Track phone-provider accepts separately from the in-app inbox row.
ALTER TABLE "FastingGuideNotification" ADD COLUMN "nativeSent" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "FastingGuideNotification" ADD COLUMN "inboxCount" INTEGER NOT NULL DEFAULT 0;
