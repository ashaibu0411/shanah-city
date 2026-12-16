import assert from "node:assert/strict";
import { studioAgenda, studioEventView } from "../src/lib/worship-studio-calendar";
import { parseChatSetlist, chatScheduleAction } from "../src/lib/worship-chat-setlist";
import { formatWorshipPlanSetlistForChat } from "../src/lib/worship-plan-links";
import type { ChurchEvent } from "../src/lib/types";
import type { WorshipServicePlan } from "../src/lib/worship-types";

const date = "2026-12-19";
const now = new Date("2026-12-16T03:00Z");
const event: ChurchEvent = {
  id: "winter", title: "Winter gathering", location: "Hall", date, startsOn: date, endsOn: date,
  featured: true, time: "6:00 PM", artworkSquareUrl: "/flyer.jpg",
};
const schedule = { ...event, id: "group-schedule-choir", groupId: "group-choir",
  title: "Special Program", time: "7:00 PM", featured: false };
const plan = {
  serviceDate: date, serviceTime: "19:00", status: "published", title: "Evening service",
  songs: [{ id: "id", librarySongId: "song", title: "Song A", key: "D", preparedBy: [] }],
} as WorshipServicePlan;
const agenda = studioAgenda([schedule, event], [plan], now);
assert.equal(agenda.next?.event?.id, event.id);
assert.equal(agenda.next?.plan, plan);
assert.equal(studioEventView(agenda.next!)?.flyer, "/flyer.jpg");
assert.equal(agenda.replacesRehearsal(Date.parse("2026-12-20T02:00Z")), true);
assert.equal(agenda.replacesRehearsal(Date.parse("2026-12-19T22:00Z")), false);
assert.equal(studioAgenda([schedule, event], [plan], new Date("2026-12-20T01:30Z")).next, undefined);
assert.equal(studioAgenda([event], [], now).next, undefined, "unrelated featured event");
const linked = { ...plan, calendarEventId: event.id };
for (const changes of [{ archived: true }, { published: false }, { groupId: "other" }, { title: "Cancelled" }]) {
  assert.equal(studioAgenda([schedule, { ...event, ...changes }], [linked], now).next, undefined);
}
const moved = { ...event, startsOn: "2026-12-23", endsOn: "2026-12-23", time: "7:30 PM" };
assert.equal(studioAgenda([schedule, moved], [linked], now).next?.when, Date.parse("2026-12-24T02:30Z"));
for (const title of ["Christmas service", "Shift Conference", "Worship concert"]) {
  assert.equal(studioAgenda([{ ...event, title, featured: false }], [], now).next?.event?.title, title);
}
const generated = formatWorshipPlanSetlistForChat(plan, new Map([["song", "Artist A"]]));
assert.match(generated, /https:\/\/shanahcity\.org\/worship\/service/);
const card = parseChatSetlist(generated);
assert.equal(card?.songs[0].artist, "Artist A");
assert.equal(card?.songs[0].key, "D");
assert.equal(card?.href, "/groups/group-choir/setlists?date=2026-12-19&time=19%3A00");
const legacy = "🎵 Worship plan: Evening\n\nOpen setlist & practice (tap link):\nhttps://shanah-city.vercel.app/worship/service?date=2026-12-19&time=19%3A00\n\n1. Song A · C\n… +2 more on the setlist page";
assert.equal(parseChatSetlist(legacy)?.total, 3);
assert.equal(parseChatSetlist(legacy.replace("shanah-city.vercel.app", "outside.example")), null);
assert.equal(parseChatSetlist(legacy + "\nAdditional free-form text"), null);
assert.equal(parseChatSetlist(legacy.replace("12-19", "02-31")), null);
assert.equal(chatScheduleAction("📅 New schedule — Evening\nOpen service setlist:\n/worship/service?date=2026-12-19&time=19%3A00")?.href, card?.href);
console.log("Worship calendar and Connect passed");
