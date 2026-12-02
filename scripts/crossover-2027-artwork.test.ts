import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { getDatesInMonth } from "../src/lib/calendar-utils";
import {
  churchEventOccurrenceDate,
  isOvernightChurchEvent,
} from "../src/lib/home-upcoming-events";

const crossover = {
  id: "event-1795059426273",
  title: "Crossover Service 2027",
  date: "A Night of Prayer, Praise and Worship",
  time: "9:00 PM – 12:00 AM MST",
  location: "380 S Potomac St, Aurora, CO 80012",
  startsOn: "2026-12-31",
  endsOn: "2027-01-01",
  rsvpEnabled: false,
};

async function main() {
  const meta = await sharp(
    readFileSync(path.join(process.cwd(), "public/events/crossover-2027.jpg")),
  ).metadata();
  assert.equal(meta.width, 1024);
  assert.equal(meta.height, 576);

  assert.equal(isOvernightChurchEvent(crossover), true);
  assert.equal(churchEventOccurrenceDate(crossover, "2026-12-02"), "2026-12-31");
  assert.equal(churchEventOccurrenceDate(crossover, "2027-01-01"), "2026-12-31");
  assert.equal(churchEventOccurrenceDate(crossover, "2027-01-02"), null);
  assert.deepEqual(getDatesInMonth(crossover, 2026, 11), ["2026-12-31"]);
  assert.deepEqual(getDatesInMonth(crossover, 2027, 0), ["2027-01-01"]);

  const series = {
    ...crossover,
    startsOn: "2026-01-01",
    endsOn: "2026-12-31",
    recurringWeekday: 4,
  };
  assert.equal(isOvernightChurchEvent(series), false);

  console.log("crossover-2027-artwork.test.ts OK");
}

main();
