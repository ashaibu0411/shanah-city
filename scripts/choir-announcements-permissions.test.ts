import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const server = readFileSync("src/lib/choir-announcements-server.ts", "utf8");
const route = readFileSync("src/app/api/groups/choir-announcements/route.ts", "utf8");
const db = readFileSync("src/lib/stores/choir-announcements-db.ts", "utf8");
const migration = readFileSync(
  "prisma/migrations/20261215220000_choir_ministry_announcements/migration.sql",
  "utf8",
);

assert.match(server, /canManageChoirAnnouncements/);
assert.match(server, /Leader access required/);
assert.match(server, /createChoirAnnouncement/);
assert.match(server, /setChoirAnnouncementPinned/);
assert.match(server, /deleteChoirAnnouncement/);
assert.match(server, /updateChoirAnnouncement/);

assert.match(route, /action === "delete"/);
assert.match(route, /action === "pin"/);
assert.match(route, /createChoirAnnouncement/);
assert.match(route, /deleteChoirAnnouncement/);
assert.match(route, /setChoirAnnouncementPinned/);

assert.match(db, /prisma\.choirMinistryAnnouncement\.create/);
assert.match(db, /prisma\.choirMinistryAnnouncement\.update/);
assert.match(db, /prisma\.choirMinistryAnnouncement\.deleteMany/);
assert.match(db, /prisma\.choirMinistryAnnouncement\.findMany/);

assert.match(migration, /CREATE TABLE IF NOT EXISTS "ChoirMinistryAnnouncement"/);
assert.match(migration, /CREATE INDEX IF NOT EXISTS/);
assert.ok(!/INSERT INTO "ChoirMinistryAnnouncement"/.test(migration), "Migration must not seed sample rows");

console.log("choir-announcements-permissions.test.ts OK");
