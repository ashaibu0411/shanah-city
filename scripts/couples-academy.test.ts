import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chdir } from "node:process";

process.env.USE_DATABASE = "0";
process.env.MARRIAGE_E2E_ISOLATED = "1";
delete process.env.DATABASE_URL;
delete process.env.DIRECT_URL;
delete process.env.DIRECT_DATABASE_URL;
delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
delete process.env.VAPID_PRIVATE_KEY;
delete process.env.VAPID_SUBJECT;
delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
delete process.env.APNS_KEY_P8;
delete process.env.APNS_KEY_ID;
delete process.env.APNS_TEAM_ID;

const isolated = mkdtempSync(join(tmpdir(), "couples-academy-"));
chdir(isolated);

const logs: string[] = [];
const original = console.info;
console.info = (...args: unknown[]) => {
  logs.push(args.map((item) => (typeof item === "string" ? item : JSON.stringify(item))).join(" "));
  original(...args);
};

async function main() {
  const curriculum = await import("../src/lib/couple-academy-curriculum");
  const library = await import("../src/lib/couple-content-library");
  const auth = await import("../src/lib/auth-server");
  const links = await import("../src/lib/stores/couple-link-json");
  const academy = await import("../src/lib/couple-academy-server");
  const notify = await import("../src/lib/couple-notify-prefs");
  const serverSource = readFileSync(new URL("../src/lib/couple-academy-server.ts", import.meta.url), "utf8");
  const editorSource = readFileSync(new URL("../src/app/api/admin/couples-content/academy/route.ts", import.meta.url), "utf8");

  assert.equal(curriculum.ACADEMY_CURRICULUM.length, 12);
  const lessons = curriculum.ACADEMY_CURRICULUM.flatMap((course) => course.lessons);
  assert.equal(lessons.length, 76);
  for (const lesson of lessons) {
    assert.ok(lesson.scriptureRef.length > 2, lesson.slug);
    assert.ok(lesson.scriptureText.length > 8, lesson.slug);
    assert.ok(lesson.teaching.length >= 280, `${lesson.slug} teaching ${lesson.teaching.length}`);
    assert.ok(lesson.discussion.length >= 2, lesson.slug);
    assert.equal(lesson.prayers.length, 3, lesson.slug);
    assert.ok(lesson.assignment.length >= 20, lesson.slug);
    assert.equal("videoUrl" in lesson, false);
  }
  assert.equal(curriculum.ACADEMY_CURRICULUM.some((course) => course.slug === "romance-and-physical-intimacy"), true);
  assert.equal(library.INTIMACY_CORNER_ENABLED, false);
  assert.equal(serverSource.includes("getReflection"), true);
  assert.equal(editorSource.includes("reflection"), false);
  assert.equal(notify.categoryForCoupleKind("academy-invite"), "academy");
  assert.equal(notify.categoryForCoupleKind("academy-assignment"), "academy");
  assert.equal(notify.defaultCoupleNotifyPrefs().categories.academy, true);

  const password = "isolated-test-password";
  const make = async (name: string, email: string) => auth.toPublicMember(await auth.createUser({ name, email, password, campusId: "shanah" }));
  const ada = await make("Ada Academy", "ada.academy@shanah-city-qa.invalid");
  const ben = await make("Ben Academy", "ben.academy@shanah-city-qa.invalid");
  const editor = await make("Editor Academy", "editor.academy@shanah-city-qa.invalid");
  const pending = await links.createCoupleLink({ userAId: ada.id, userBId: ben.id, requestedBy: ada.id });
  await links.updateCoupleLinkStatus(pending.id, "active");
  process.env.ADMIN_BOOTSTRAP_EMAIL = editor.email;

  const before = await academy.listAcademyForMember(ada);
  assert.equal(before.preparing, true);
  assert.equal(before.courses.length, 0);
  assert.equal(before.upcomingCatalog?.length, 12);
  assert.ok(before.upcomingCatalog?.some((course) => course.title.includes("God's Design")));
  for (const course of before.upcomingCatalog ?? []) {
    assert.equal("teaching" in course, false);
    assert.equal("lessons" in course, false);
    assert.ok(typeof course.summary === "string" && course.summary.length > 0);
  }

  const drafted = await academy.listAcademyForEditor(editor);
  assert.equal(drafted.counts.courses, 12);
  assert.equal(drafted.counts.lessons, 76);
  assert.equal(drafted.counts.draft, 12);
  assert.equal(JSON.stringify(drafted).includes("videoUrl\":null") || JSON.stringify(drafted).includes("\"videoUrl\":null"), true);
  await assert.rejects(() => academy.publishAcademyCourse(editor, "gods-design-for-marriage", null), /Review the course/);
  await assert.rejects(() => academy.inviteAcademyPartner(ada, "gods-design-for-marriage"), /Publish the course/);

  const secret = "the cedar chest reflection";
  await assert.rejects(() => academy.saveAcademyReflection(ada, "gods-design-for-marriage", "covenant-not-contract", secret), /not available/);

  await academy.reviewAcademyCourse(editor, "gods-design-for-marriage");
  const future = new Date(Date.now() + 86_400_000).toISOString();
  await academy.publishAcademyCourse(editor, "gods-design-for-marriage", future);
  const scheduled = await academy.listAcademyForMember(ada);
  assert.equal(scheduled.preparing, true);

  await academy.publishAcademyCourse(editor, "gods-design-for-marriage", null);
  const live = await academy.listAcademyForMember(ada);
  assert.equal(live.preparing, false);
  assert.equal(live.courses.some((course) => course.slug === "gods-design-for-marriage"), true);
  assert.equal(live.courses.some((course) => course.slug === "art-of-communication"), false);

  await academy.saveAcademyReflection(ada, "gods-design-for-marriage", "covenant-not-contract", secret);
  const personal = "only ada ledger note";
  await academy.saveAcademyAssignment(ada, "gods-design-for-marriage", "covenant-not-contract", personal, false);
  const sharedText = "the shared grocery plan";
  logs.length = 0;
  await academy.saveAcademyAssignment(ada, "gods-design-for-marriage", "covenant-not-contract", sharedText, true);
  const benLesson = await academy.openAcademyLesson(ben, "gods-design-for-marriage", "covenant-not-contract");
  assert.equal(JSON.stringify(benLesson).includes(secret), false);
  assert.equal(JSON.stringify(benLesson).includes(personal), false);
  assert.equal(benLesson.partnerSharedAssignment, sharedText);
  const editorAfter = JSON.stringify(await academy.listAcademyForEditor(editor));
  assert.equal(editorAfter.includes(secret), false);
  assert.equal(editorAfter.includes(personal), false);
  assert.equal(editorAfter.includes(sharedText), false);
  const preview = JSON.stringify(await academy.previewAcademyCourse(editor, "gods-design-for-marriage"));
  assert.equal(preview.includes(secret), false);
  assert.equal(logs.join("\n").includes(sharedText), false);
  assert.equal(logs.some((line) => line.includes("academy-assignment")), true);

  const course = await academy.openAcademyCourse(ada, "gods-design-for-marriage");
  for (const lesson of course.lessons) {
    await academy.completeAcademyLesson(ada, "gods-design-for-marriage", lesson.slug);
  }
  const finished = await academy.openAcademyCourse(ada, "gods-design-for-marriage");
  assert.equal(finished.certificate?.holderName, "Ada Academy");
  assert.equal(finished.lessons.every((lesson) => lesson.completed), true);
  const benCourse = await academy.openAcademyCourse(ben, "gods-design-for-marriage");
  assert.equal(benCourse.certificate, null);
  assert.equal(benCourse.lessons.some((lesson) => lesson.partnerCompleted), true);

  await academy.updateAcademyCourse(editor, "art-of-communication", { title: "Edited communication title" });
  await academy.listAcademyForEditor(editor);
  const still = (await academy.listAcademyForEditor(editor)).courses.find((item) => item.slug === "art-of-communication");
  assert.equal(still?.title, "Edited communication title");
  assert.equal(still?.status, "draft");

  console.info("couples academy tests passed", { courses: 12, lessons: 76 });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
