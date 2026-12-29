import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  buildClassroomResourcePack,
  curriculumQuarterSummary,
  curriculumClassroomSummary,
  curriculumInitialClassroomWeek,
  Q1_2027_FAMILY_SERVICE_DATE,
  SHANAH_2027_THEME,
} from "../src/lib/kids-curriculum-resource-pack";
import { Q1_2027_LESSONS, Q1_2027_ROOMS } from "../src/lib/kids-curriculum-2027-q1";

assert.equal(SHANAH_2027_THEME, "Expansion");
assert.equal(Q1_2027_LESSONS.length, 13, "Q1 must preserve 13 weeks.");
assert.equal(Q1_2027_ROOMS.length, 4, "Q1 must preserve 4 classrooms.");

const quarter = curriculumQuarterSummary();
assert.equal(quarter.length, 13, "Quarter summary should include every week.");
assert.equal(Q1_2027_LESSONS.length * Q1_2027_ROOMS.length, 52, "Q1 must preserve 52 lesson plans.");
assert.equal(Q1_2027_FAMILY_SERVICE_DATE, "2027-01-03");
for (let room = 0; room < 4; room++) {
  const scheduled = curriculumClassroomSummary(room);
  assert.equal(scheduled.length, 12);
  assert.equal(scheduled[0].date, "2027-01-10");
  assert.equal(scheduled[0].weekIndex, 1, "Do not renumber stored review or resource keys");
  assert.equal(scheduled.at(-1)?.date, "2027-03-28");
  assert.deepEqual(scheduled, curriculumQuarterSummary(room).slice(1));
}
assert.equal(curriculumInitialClassroomWeek(), 1);
assert.equal(curriculumInitialClassroomWeek("week-01"), 1);
assert.equal(curriculumInitialClassroomWeek("week-02"), 1);
assert.equal(curriculumInitialClassroomWeek("week-13"), 12);
assert.equal(curriculumInitialClassroomWeek("week-99"), 1);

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

const uniqueVideos = new Set<string>();
const uniquePassages = new Set<string>();
const uniqueChallenges = new Set<string>();
const uniqueColoring = new Set<string>();
const teenQuarter = curriculumQuarterSummary(3);
for (let week = 0; week < Q1_2027_LESSONS.length; week += 1) {
  const pack = buildClassroomResourcePack(week, 3);
  const child = Q1_2027_LESSONS[week];
  assert.equal(pack.roomLabel, "Teens (12–19)");
  assert.equal(pack.teacherScript.reduce((total, segment) => total + segment.minutes, 0), 45);
  assert.equal(pack.date, child.date);
  assert.notEqual(pack.title, child.title);
  assert.notEqual(pack.passage, child.passage);
  assert.notEqual(pack.verse, child.verse);
  assert.notEqual(pack.storySummary, child.scenes.join(" "));
  assert.equal(teenQuarter[week].title, pack.title);
  assert.equal(teenQuarter[week].passage, pack.passage);
  assert.ok(pack.teenStudy);
  for (const field of [pack.teenStudy.context, pack.teenStudy.story, pack.teenStudy.question, pack.teenStudy.caseStudy, pack.teenStudy.activity, pack.teenStudy.weeklyChallenge, pack.teenStudy.takeHome]) {
    assert.ok(field.trim().length > 20, "Missing unified Teens lesson content");
  }
  assert.equal(pack.teacherScript.length, 5, "One 45-minute study for all learners");
  assert.equal(pack.media.length, 1);
  assert.notEqual(pack.media[0].url, child.video);
  assert.equal(pack.media[0].url, pack.teenStudy.video);
  assert.equal(pack.coloring, undefined);
  assert.equal(pack.printableResources.filter(x => x.href.endsWith("?resource=worksheet")).length, 1);
  uniqueVideos.add(pack.media[0].url);
  uniquePassages.add(pack.passage);
  uniqueChallenges.add(pack.teenStudy.weeklyChallenge);
  const weekSlug = "week-" + String(week + 1).padStart(2, "0");
  const asset = JSON.parse(readFileSync("src/lib/kids-coloring-assets/" + weekSlug + ".json", "utf8"));
  const pdf = Buffer.from(asset.pdf, "base64");
  const png = Buffer.from(asset.png, "base64");
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  assert.match(pdf.toString("latin1"), /\/MediaBox\s*\[\s*0\s+0\s+612\s+792\s*\]/);
  assert.equal((pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length, 1);
  assert.deepEqual([...png.subarray(0,8)], [137,80,78,71,13,10,26,10]);
  assert.equal(png.readUInt32BE(16), 612);
  assert.equal(png.readUInt32BE(20), 792);
  uniqueColoring.add(createHash("sha256").update(pdf).digest("hex"));
  for (let room = 0; room < 3; room += 1) {
    const kids = buildClassroomResourcePack(week, room);
    assert.equal(kids.teenStudy, undefined);
    assert.equal(kids.title, child.title);
    assert.equal(kids.passage, child.passage);
    assert.equal(kids.verse, child.verse);
    assert.equal(kids.media[1].url, child.video);
    assert.ok(kids.coloring);
    assert.match(kids.coloring.download, new RegExp(weekSlug + "/(nursery|preschool|elementary)/coloring$"));
  }
}
assert.equal(uniqueVideos.size, 13, "A distinct study video for each Teens lesson");
assert.equal(uniquePassages.size, 13, "Distinct Teens Scripture studies");
assert.equal(uniqueChallenges.size, 13, "A unique practical challenge each week");
assert.equal(uniqueColoring.size, 13, "A different genuine coloring PDF each Sunday");
assert.equal(Q1_2027_ROOMS[3], "Youth (12+)", "Existing operational assignment label must remain stable");
console.log("kids-curriculum-q1-integrity.test.ts OK");

