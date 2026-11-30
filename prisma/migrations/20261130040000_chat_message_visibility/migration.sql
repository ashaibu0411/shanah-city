ALTER TABLE "ChatAttachmentMeta" ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE TABLE "ChatMessageHidden" (
    "userId" TEXT NOT NULL,
    "channelType" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    CONSTRAINT "ChatMessageHidden_pkey" PRIMARY KEY ("userId", "channelType", "channelId", "messageId")
);
