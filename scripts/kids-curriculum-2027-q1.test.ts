import assert from "node:assert/strict";
import { Q1_2027_LESSONS, Q1_2027_ROOMS, Q1_2027_TIMINGS } from "../src/lib/kids-curriculum-2027-q1";
import { existsSync } from "node:fs";

assert.equal(Q1_2027_LESSONS.length, 13);
assert.equal(Q1_2027_ROOMS.length, 4);
assert.equal(Q1_2027_TIMINGS.length, 4);
for (const [index, lesson] of Q1_2027_LESSONS.entries()) {
  const date = new Date(lesson.date + "T12:00:00Z");
  assert.equal(date.getUTCDay(), 0);
  assert.equal(date.toISOString().slice(0,10), new Date(Date.UTC(2027,0,3 + index * 7,12)).toISOString().slice(0,10));
  assert.equal(lesson.classes.length, 4);
  assert.equal(lesson.scenes.length, 3);
  assert(lesson.classes.every((plan) => plan.goal && plan.activity && plan.question && plan.materials));
  assert.equal(new URL(lesson.gallery).hostname, "www.freebibleimages.org");
  assert.equal(new URL(lesson.video).hostname, "www.youtube.com");
  assert(existsSync("public/kids-curriculum/2027-q1/week-" + String(index+1).padStart(2,"0") + ".webp"));
}
console.log("13 weeks, four rooms, 52 complete class plans, 13 images, and matching media URL formats verified");
