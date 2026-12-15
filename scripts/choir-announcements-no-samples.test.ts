import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const server = readFileSync("src/lib/choir-announcements-server.ts", "utf8");

assert.match(server, /never invents sample/);
assert.ok(!/isSample:\s*true/.test(server), "Must not mark feed items as samples");
assert.ok(
  !/SAMPLE_|sampleAnnouncements|getSampleAnnouncement/.test(server),
  "Must not synthesize sample announcement content",
);
assert.match(server, /useDatabase\(\)/);
assert.match(server, /announcementsDb/);

console.log("choir-announcements-no-samples.test.ts OK");
