-- One stored settlement per Anedot donation, kept until Finance posts the gift.
CREATE TABLE "GivingAnedotPendingSettlement" (
    "anedotDonationId" TEXT NOT NULL,
    "settlementAt" TIMESTAMP(3),
    "resourceId" TEXT,
    "requestId" TEXT,
    "appliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GivingAnedotPendingSettlement_pkey" PRIMARY KEY ("anedotDonationId")
);
