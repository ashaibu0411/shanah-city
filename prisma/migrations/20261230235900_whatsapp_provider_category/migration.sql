-- Preserve the intended category and existing test history. Null means not yet reconciled.
ALTER TABLE "WhatsAppContentTemplate" ADD COLUMN "providerCategory" TEXT;
