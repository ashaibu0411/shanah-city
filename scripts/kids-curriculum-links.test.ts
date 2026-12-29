import assert from "node:assert/strict";
import { Q1_2027_LESSONS } from "../src/lib/kids-curriculum-2027-q1";
import { buildClassroomResourcePack } from "../src/lib/kids-curriculum-resource-pack";

async function main() {
  const uniqueExternal = new Map<string, string>();
  for (const [week, lesson] of Q1_2027_LESSONS.entries()) {
    uniqueExternal.set(lesson.gallery, `gallery:${lesson.date}`);
    uniqueExternal.set(lesson.video, `video:${lesson.date}`);
    for (const item of buildClassroomResourcePack(week, 3).media) uniqueExternal.set(item.url, `teens-video:${lesson.date}`);
  }

  const failures: string[] = [];

  async function checkUrl(url: string, label: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": "shanah-kids-curriculum-verifier/1.0" },
    });
    if (response.status < 200 || response.status >= 400) {
      failures.push(`${label} -> ${url} status=${response.status}`);
    }
  } catch (error) {
    failures.push(`${label} -> ${url} error=${error instanceof Error ? error.message : String(error)}`);
  } finally {
    clearTimeout(timeout);
  }
  }

  for (const [url, label] of uniqueExternal.entries()) {
    // eslint-disable-next-line no-await-in-loop
    await checkUrl(url, label);
  }

  for (let week = 0; week < Q1_2027_LESSONS.length; week += 1) {
    for (let room = 0; room < 4; room += 1) {
      const pack = buildClassroomResourcePack(week, room);
      assert.ok(pack.printableResources.every((entry) => entry.href.startsWith("/kids-ministry/curriculum/print/")));
      assert.ok(pack.parentTakeHome.href.startsWith("/kids-ministry/curriculum/parent/"));
    }
  }

  if (failures.length > 0) {
    console.error("Broken external links:");
    for (const item of failures) console.error(`- ${item}`);
  }
  assert.equal(failures.length, 0, "All external media links must resolve.");
  console.log("kids-curriculum-links.test.ts OK");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});


