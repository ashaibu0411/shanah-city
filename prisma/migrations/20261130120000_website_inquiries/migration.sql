CREATE TABLE "WebsiteInquiry" (
    "id" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "organization" TEXT,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "subject" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'new',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "adminNotes" TEXT,
    "repliedAt" TIMESTAMP(3),
    "repliedById" TEXT,
    "repliedByName" TEXT,
    "adminEmailId" TEXT,
    "adminEmailStatus" TEXT,
    "ackEmailId" TEXT,
    "ackEmailStatus" TEXT,
    "replyEmailId" TEXT,
    "replyEmailStatus" TEXT,
    "sourceIp" TEXT,
    "userAgent" TEXT,

    CONSTRAINT "WebsiteInquiry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "WebsiteInquiry_status_submittedAt_idx" ON "WebsiteInquiry"("status", "submittedAt");
CREATE INDEX "WebsiteInquiry_submittedAt_idx" ON "WebsiteInquiry"("submittedAt");
CREATE INDEX "WebsiteInquiry_email_idx" ON "WebsiteInquiry"("email");