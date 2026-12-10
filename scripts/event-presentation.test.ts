import assert from "node:assert/strict";
import {
  announcementFlyer,
  applyEventEdit,
  eventEditScope,
  mergeOutlookEvent,
  planOutlookSync,
  resetOutlookField,
} from "../src/lib/event-presentation";
import type { ChurchEvent } from "../src/lib/types";

function event(partial: Partial<ChurchEvent>): ChurchEvent {
  return {
    id: partial.id ?? "outlook-1",
    title: partial.title ?? "Prayer",
    date: partial.date ?? "Friday, Dec 19",
    time: partial.time ?? "7:00 PM",
    location: partial.location ?? "Sanctuary",
    ...partial,
  };
}

const existing = event({
  artworkWideUrl: "/events/hail-the-king-2026.jpg",
  featured: true,
  presentation: {
    theme: "The Kingdom Has Come",
    scripture: "Isaiah 9:7 (NKJV)",
    doorsOpen: "6:00 PM",
    displayTitle: "Hail the King",
    scheduleOverrides: { title: true },
  },
  title: "Hail the King",
});

const incoming = event({
  title: "Hail the King: Thy Kingdom Come",
  date: "Sat, Dec 19, 2026",
  time: "6:00 PM",
  location: "380 S Potomac St",
});

const merged = mergeOutlookEvent(existing, incoming, "2026-12-10T00:00:00.000Z");
assert.equal(merged.title, "Hail the King");
assert.equal(merged.date, "Sat, Dec 19, 2026");
assert.equal(merged.artworkWideUrl, "/events/hail-the-king-2026.jpg");
assert.equal(merged.presentation?.theme, "The Kingdom Has Come");
assert.equal(merged.featured, true);
assert.equal(merged.outlookSnapshot?.title, "Hail the King: Thy Kingdom Come");

const second = mergeOutlookEvent(merged, { ...incoming, time: "6:30 PM" }, "2026-12-11T00:00:00.000Z");
assert.equal(second.artworkWideUrl, "/events/hail-the-king-2026.jpg");
assert.equal(second.presentation?.scripture, "Isaiah 9:7 (NKJV)");
assert.equal(second.time, "6:30 PM");

const reset = resetOutlookField(merged, "title");
assert.equal(reset.title, "Hail the King: Thy Kingdom Come");
assert.equal(reset.presentation?.scheduleOverrides?.title, false);

const local = event({ id: "event-local", artworkWideUrl: "/events/custom.jpg" });
const plan = planOutlookSync([existing, local, event({ id: "outlook-gone" })], [incoming], (id) => id.startsWith("outlook-"));
assert.equal(plan.upserts.length, 1);
assert.deepEqual(plan.removals, ["outlook-gone"]);
assert.equal(plan.cancellations.length, 0);

const kept = planOutlookSync(
  [event({ id: "outlook-gone", artworkWideUrl: "/events/custom.jpg", featured: true })],
  [],
  (id) => id.startsWith("outlook-"),
);
assert.equal(kept.removals.length, 0);
assert.equal(kept.cancellations[0]?.archived, true);
assert.equal(kept.cancellations[0]?.outlookSnapshot?.cancelled, true);
assert.equal(kept.cancellations[0]?.artworkWideUrl, "/events/custom.jpg");

assert.equal(eventEditScope(event({ date: "Every Friday", recurringWeekday: 5 })), "series");
assert.equal(eventEditScope(event({ date: "December 19, 2026" })), "occurrence");

assert.equal(
  announcementFlyer({ flyerOverride: false, flyerUrl: "/old.jpg" }, { artworkWideUrl: "/events/hail-the-king-2026.jpg" }),
  "/events/hail-the-king-2026.jpg",
);
assert.equal(
  announcementFlyer({ flyerOverride: true, flyerUrl: "/custom.jpg" }, { artworkWideUrl: "/events/hail-the-king-2026.jpg" }),
  "/custom.jpg",
);

const edited = applyEventEdit(existing, { theme: "The Kingdom Has Come", status: "published", infoUrl: "https://shanahcity.org/events" });
assert.equal(edited.presentation?.infoUrl, "https://shanahcity.org/events");
assert.equal(edited.published, true);
assert.throws(() => applyEventEdit(existing, { infoUrl: "notes" }), /http/);

const duplicate = planOutlookSync([existing], [incoming, incoming], (id) => id.startsWith("outlook-"));
assert.equal(new Set(duplicate.upserts.map((item) => item.id)).size, 1);

console.log("event-presentation.test.ts OK");
