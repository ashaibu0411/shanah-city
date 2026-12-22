-- Additive, per-account preferences. No existing data is modified.
CREATE TABLE "MemberHomeShortcut" (
    "userId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "pinnedAt" TIMESTAMP(3),
    "visits" INTEGER NOT NULL DEFAULT 0,
    "lastVisitedAt" TIMESTAMP(3),
    CONSTRAINT "MemberHomeShortcut_pkey" PRIMARY KEY ("userId", "path")
);
ALTER TABLE "MemberHomeShortcut" ADD CONSTRAINT "MemberHomeShortcut_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
