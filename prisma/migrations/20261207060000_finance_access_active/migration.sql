-- Existing grants stay active. Finance suspend sets active to false without deleting the member or other ministry permissions.
ALTER TABLE "DelegatedPermission" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
