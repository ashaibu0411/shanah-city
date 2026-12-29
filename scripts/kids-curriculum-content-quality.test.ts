import assert from "node:assert/strict";
import { Q1_2027_LESSONS, Q1_2027_ROOMS } from "../src/lib/kids-curriculum-2027-q1";
import { buildClassroomResourcePack, SHANAH_2027_THEME } from "../src/lib/kids-curriculum-resource-pack";

assert.equal(SHANAH_2027_THEME, "Expansion");
assert.equal(Q1_2027_LESSONS.length, 13);
assert.equal(Q1_2027_ROOMS.length, 4);

let totalPlans = 0;
let youthFocusCount = 0;

for (let week = 0; week < Q1_2027_LESSONS.length; week += 1) {
  const lesson = Q1_2027_LESSONS[week];
  assert.ok(lesson.title.trim().length >= 8, `Week ${week + 1}: title too short`);
  assert.ok(lesson.passage.trim().length >= 6, `Week ${week + 1}: passage missing`);
  assert.ok(lesson.scenes.length >= 3, `Week ${week + 1}: needs story scenes`);
  assert.ok(/^https:\/\/www\.youtube\.com\//.test(lesson.video), `Week ${week + 1}: invalid video host`);
  assert.ok(/^https:\/\/www\.freebibleimages\.org\//.test(lesson.gallery), `Week ${week + 1}: invalid gallery host`);

  for (let room = 0; room < Q1_2027_ROOMS.length; room += 1) {
    totalPlans += 1;
    const pack = buildClassroomResourcePack(week, room);
    assert.ok(pack.teacherScript.length >= 5, `Week ${week + 1}/${Q1_2027_ROOMS[room]} script incomplete`);
    assert.ok(pack.media.length >= (room === 3 ? 1 : 2), `Week ${week + 1}/${Q1_2027_ROOMS[room]} media missing`);
    assert.ok(pack.prepChecklist.length >= 6, `Week ${week + 1}/${Q1_2027_ROOMS[room]} prep checklist incomplete`);
    assert.ok(pack.scriptureMemoryExercises.length >= 3, `Week ${week + 1}/${Q1_2027_ROOMS[room]} memory exercises incomplete`);
    assert.ok(pack.parentTakeHome.summary.includes(room === 3 ? "Shanah Teens" : "Shanah Kids"), `Week ${week + 1}/${Q1_2027_ROOMS[room]} missing take-home summary`);
    assert.ok(pack.printableResources.length >= 4, `Week ${week + 1}/${Q1_2027_ROOMS[room]} printable set incomplete`);
    assert.ok(pack.printableResources.every((entry) => entry.href.includes("/kids-ministry/curriculum/print/")), "Printable URL must target print route");
    assert.ok(pack.parentTakeHome.href.includes("/kids-ministry/curriculum/parent/"), "Take-home URL must target parent route");
    assert.ok(
      pack.weeklyTheme.toLowerCase().includes("growing"),
      `Week ${week + 1}/${Q1_2027_ROOMS[room]} missing growth theme alignment`,
    );

    if (room === 3) {
      assert.equal(pack.media.length, 1);
      assert.equal(new URL(pack.media[0].url).hostname, "bibleproject.com");
      assert.notEqual(pack.media[0].url, lesson.video);
      assert.notEqual(pack.media[0].url, lesson.gallery);
      assert.equal(pack.coloring, undefined);
      assert.ok(pack.teenStudy?.context && pack.teenStudy.caseStudy && pack.teenStudy.weeklyChallenge);
      const youth = (pack.youthFormationFocus ?? []).join(" ").toLowerCase();
      assert.match(youth, /identity/);
      assert.match(youth, /discipleship/);
      assert.match(youth, /apologetics/);
      assert.match(youth, /purpose/);
      assert.match(youth, /practical christian living/);
      youthFocusCount += 1;
    } else {
      assert.equal(pack.media[0].url, lesson.gallery);
      assert.equal(pack.media[1].url, lesson.video);
      assert.ok(pack.coloring?.preview.endsWith("?format=png"));
      assert.ok(pack.coloring?.download.endsWith("/coloring"));
      assert.equal(pack.printableResources.length, 5);
    }
  }
}

assert.equal(totalPlans, 52, "All 52 classroom lesson plans must be preserved.");
assert.equal(youthFocusCount, 13, "Youth formation focus must exist in all 13 youth plans.");

console.log("kids-curriculum-content-quality.test.ts OK");

