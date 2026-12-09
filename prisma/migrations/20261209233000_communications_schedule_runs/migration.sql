-- AlterTable
ALTER TABLE "CommunicationCampaign" ADD COLUMN "recurrence" TEXT,
ADD COLUMN "recurrenceWeekday" INTEGER,
ADD COLUMN "recurrenceTime" TEXT,
ADD COLUMN "staleAfterMinutes" INTEGER NOT NULL DEFAULT 90;

-- CreateTable
CREATE TABLE "CommunicationScheduleRun" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "occurrenceKey" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommunicationScheduleRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CommunicationScheduleRun_campaignId_occurrenceKey_key" ON "CommunicationScheduleRun"("campaignId", "occurrenceKey");
