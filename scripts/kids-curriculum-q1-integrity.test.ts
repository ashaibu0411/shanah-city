import assert from "node:assert/strict";
import {
  buildClassroomResourcePack,
  curriculumQuarterSummary,
  SHANAH_2027_THEME,
} from "../src/lib/kids-curriculum-resource-pack";
import { Q1_2027_LESSONS, Q1_2027_ROOMS } from "../src/lib/kids-curriculum-2027-q1";

assert.equal(SHANAH_2027_THEME, "Expansion");
assert.equal(Q1_2027_LESSONS.length, 13, "Q1 must preserve 13 weeks.");
assert.equal(Q1_2027_ROOMS.length, 4, "Q1 must preserve 4 classrooms.");

const quarter = curriculumQuarterSummary();
assert.equal(quarter.length, 13, "Quarter summary should include every week.");
assert.equal(Q1_2027_LESSONS.length * Q1_2027_ROOMS.length, 52, "Q1 must preserve 52 lesson plans.");

for (let week = 0; week < Q1_2027_LESSONS.length; week += 1) {
  for (let room = 0; room < Q1_2027_ROOMS.length; room += 1) {
    const pack = buildClassroomResourcePack(week, room);
    assert.ok(pack.teacherScript.length >= 4, `Missing script segments for week ${week + 1}, room ${room + 1}`);
    assert.ok(pack.prepChecklist.length >= 5, `Missing prep checklist for week ${week + 1}, room ${room + 1}`);
    assert.ok(pack.scriptureMemoryExercises.length >= 2, `Missing memory exercises for week ${week + 1}, room ${room + 1}`);
    assert.ok(pack.printableResources.length >= 3, `Missing printables for week ${week + 1}, room ${room + 1}`);
    assert.ok(pack.parentTakeHome.href.includes("/kids-ministry/curriculum/parent/"), "Parent take-home route must be wired.");
  }
}

const youthPack = buildClassroomResourcePack(0, 3);
const youthFocus = (youthPack.youthFormationFocus ?? []).join(" ").toLowerCase();
assert.match(youthFocus, /identity/);
assert.match(youthFocus, /discipleship/);
assert.match(youthFocus, /apologetics/);
assert.match(youthFocus, /purpose/);
assert.match(youthFocus, /practical christian living/);

const discussions = new Set<string>();
const challenges = new Set<string>();
for (let week = 0; week < Q1_2027_LESSONS.length; week += 1) {
  const pack = buildClassroomResourcePack(week, 3);
  assert.equal(pack.roomLabel, "Teens (12–19)");
  assert.equal(pack.teacherScript.reduce((total, segment) => total + segment.minutes, 0), 45);
  assert.equal(pack.passage, Q1_2027_LESSONS[week].passage);
  assert.equal(pack.verse, Q1_2027_LESSONS[week].verse);
  assert.equal(pack.teenDifferentiation?.applications.length, 3);
  assert.ok(pack.teenDifferentiation?.coreTruth);
  assert.deepEqual(pack.teenDifferentiation?.applications.map((band) => band.ages), ["12–14", "15–17", "18–19"]);
  for (const band of pack.teenDifferentiation!.applications) {
    for (const field of [band.discussion, band.activity, band.weeklyChallenge, band.takeHome]) {
      assert.ok(field.trim().length > 20, "Missing age-tailored content");
    }
    discussions.add(band.discussion);
    challenges.add(band.weeklyChallenge);
  }
  for (let room = 0; room < 3; room += 1) {
    assert.equal(buildClassroomResourcePack(week, room).teenDifferentiation, undefined);
  }
}
assert.equal(discussions.size, 39, "Each age band/week needs its own discussion");
assert.equal(challenges.size, 39, "Each age band/week needs its own challenge");
assert.equal(Q1_2027_ROOMS[3], "Youth (12+)", "Existing operational assignment label must remain stable");
console.log("kids-curriculum-q1-integrity.test.ts OK");

