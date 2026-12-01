import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const config = JSON.parse(readFileSync("vercel.json", "utf8")) as {
  crons: { path: string; schedule: string }[];
};

for (const cron of config.crons) {
  const parts = cron.schedule.trim().split(/\s+/);
  assert.equal(
    parts.length,
    5,
    `${cron.path}: Vercel cron must have 5 fields, got ${parts.length}: "${cron.schedule}"`,
  );
}

console.log(`vercel cron expressions OK (${config.crons.length} schedules)`);