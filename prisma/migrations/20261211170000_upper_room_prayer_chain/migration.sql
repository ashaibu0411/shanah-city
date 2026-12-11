CREATE TABLE "UpperRoomControl" (
    "id" TEXT NOT NULL,
    "stateJson" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "UpperRoomControl_pkey" PRIMARY KEY ("id")
);
