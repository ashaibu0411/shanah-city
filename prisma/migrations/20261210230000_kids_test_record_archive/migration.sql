CREATE TABLE "KidsTestRecordArchive" (
    "id" TEXT NOT NULL,
    "sourceTable" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "KidsTestRecordArchive_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "KidsTestRecordArchive_sourceId_key" ON "KidsTestRecordArchive"("sourceId");

-- Authorized test check-ins only. A matching id with any other child name, parent account, or family profile is left in place.
INSERT INTO "KidsTestRecordArchive" ("id", "sourceTable", "sourceId", "label", "detail", "occurredAt")
SELECT
    'archive-' || k."id",
    'KidCheckIn',
    k."id",
    k."childName",
    k."parentName" || ' · ' || k."ageGroup" || ' · ' || k."service",
    k."checkedInAt"
FROM "KidCheckIn" k
WHERE k."parentUserId" IS NULL
  AND k."familyMemberId" IS NULL
  AND k."parentName" ILIKE 'test parent%'
  AND (k."id", k."childName") IN (
    ('kid-831782ff-719c-484f-afbe-579e03f210cd', 'Test child 1'),
    ('kid-5505daba-5316-48bc-beac-e7619f2fb9df', 'Test child 2'),
    ('kid-57c90f1b-d0d6-47df-bbcc-3f7808818869', 'Test child')
  )
ON CONFLICT ("sourceId") DO NOTHING;

DELETE FROM "KidsParentNotice"
WHERE "checkInId" IN (SELECT "sourceId" FROM "KidsTestRecordArchive" WHERE "sourceTable" = 'KidCheckIn');

DELETE FROM "KidsParentAlertAudit"
WHERE "alertId" IN (
    SELECT "id" FROM "KidsParentAlert"
    WHERE "checkInId" IN (SELECT "sourceId" FROM "KidsTestRecordArchive" WHERE "sourceTable" = 'KidCheckIn')
);

DELETE FROM "KidsParentAlert"
WHERE "checkInId" IN (SELECT "sourceId" FROM "KidsTestRecordArchive" WHERE "sourceTable" = 'KidCheckIn');

DELETE FROM "KidsIncident"
WHERE "checkInId" IN (SELECT "sourceId" FROM "KidsTestRecordArchive" WHERE "sourceTable" = 'KidCheckIn');

DELETE FROM "KidCheckIn"
WHERE "id" IN (SELECT "sourceId" FROM "KidsTestRecordArchive" WHERE "sourceTable" = 'KidCheckIn');

-- Test arrival requests whose child list is only those three names. Phone numbers and care notes are not copied.
INSERT INTO "KidsTestRecordArchive" ("id", "sourceTable", "sourceId", "label", "detail", "occurredAt")
SELECT
    'archive-' || a."id",
    'KidsArrivalRequest',
    a."id",
    (
        SELECT string_agg(item->>'name', ', ' ORDER BY item->>'name')
        FROM jsonb_array_elements(a."children"::jsonb) item
    ),
    'reviewed test arrival',
    a."createdAt"
FROM "KidsArrivalRequest" a
WHERE a."id" IN ('cmwtkzk52000008kxgl3kv7hr', 'cmwtm5tpc000008l3mxnecsif')
  AND a."parentUserId" IS NULL
  AND a."guardianName" ILIKE '%test%'
  AND jsonb_typeof(a."children"::jsonb) = 'array'
  AND NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(a."children"::jsonb) item
    WHERE COALESCE(item->>'name', '') NOT IN ('Test child', 'Test child 1', 'Test child 2')
  )
ON CONFLICT ("sourceId") DO NOTHING;

DELETE FROM "KidsArrivalRequest"
WHERE "id" IN (SELECT "sourceId" FROM "KidsTestRecordArchive" WHERE "sourceTable" = 'KidsArrivalRequest');
