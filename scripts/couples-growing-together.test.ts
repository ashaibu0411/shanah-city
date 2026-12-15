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

const isolated = mkdtempSync(join(tmpdir(), "couples-growing-"));
chdir(isolated);

async function main() {
  const seeds = await import("../src/lib/couple-growing-becoming-one");
  const types = await import("../src/lib/couple-growing-types");
  const auth = await import("../src/lib/auth-server");
  const links = await import("../src/lib/stores/couple-link-json");
  const growing = await import("../src/lib/couple-growing-server");
  const prayerTypes = await import("../src/lib/couple-prayer-journal-types");
  const library = await import("../src/lib/couple-content-library");

  const allSeeds = seeds.becomingOneSeeds();
  assert.equal(allSeeds.length, 31);
  assert.equal(allSeeds[0]?.published, true);
  assert.ok((allSeeds[0]?.body.length ?? 0) >= 240);
  assert.equal(allSeeds[0]?.prayerPoints.length, 5);
  assert.equal(allSeeds.filter((day) => day.published).length, 1);
  assert.equal(types.GROWING_SERIES_SECTIONS.length, 7);
  assert.equal(types.SPIRITUAL_GOAL_TEMPLATES.length, 5);
  assert.equal(library.INTIMACY_CORNER_ENABLED, false);

  const categoryIds = prayerTypes.COUPLE_PRAYER_JOURNAL_CATEGORIES.map((entry) => entry.id);
  assert.ok(categoryIds.includes("pray-for-spouse"));
  assert.ok(categoryIds.includes("spiritual-growth"));
  assert.ok(categoryIds.includes("our-children"));
  assert.ok(categoryIds.includes("financial"));

  const validImport = seeds.validateGrowingDayImport({
    day: 2,
    title: "One Purpose Under God",
    scriptureRef: "Amos 3:3",
    body: [
      "Line one of substantive marriage teaching for the couple altar.",
      "Line two keeps the focus on walking in agreement under God.",
      "Line three invites patience when preferences differ.",
      "Line four reminds spouses to return to shared purpose.",
      "Line five closes with a call to humble unity this week.",
      "Line six seals the devotion with hope for the household.",
    ].join("\n"),
    marriageApplication: "Choose one decision this week and seek agreement before acting.",
    prayerPoints: ["One", "Two", "Three", "Four", "Five"],
    declaration: "We walk in agreement under God.",
    furtherStudy: ["Psalm 133:1", "Philippians 2:2", "Ephesians 4:3"],
    discussionQuestion: "Where do we need clearer shared purpose?",
    assignment: "Write one shared purpose sentence and keep it visible for a week.",
  });
  assert.equal(validImport.day, 2);
  assert.equal(validImport.published, true);

  assert.throws(() => seeds.validateGrowingDayImport({ day: 2, title: "x", body: "short" }), /prayer points|body/i);

  const password = "isolated-test-password";
  const make = async (name: string, email: string) =>
    auth.toPublicMember(await auth.createUser({ name, email, password, campusId: "shanah" }));
  const ada = await make("Ada Growing", "ada.growing@shanah-city-qa.invalid");
  const ben = await make("Ben Growing", "ben.growing@shanah-city-qa.invalid");
  const outsider = await make("Outsider Growing", "outsider.growing@shanah-city-qa.invalid");
  const pending = await links.createCoupleLink({ userAId: ada.id, userBId: ben.id, requestedBy: ada.id });
  await links.updateCoupleLinkStatus(pending.id, "active");

  await assert.rejects(() => growing.getGrowingHome(outsider), /link|spouse|couple/i);

  const home = await growing.getGrowingHome(ada);
  assert.equal(home.title, "Growing Together");
  assert.equal(home.subtitle, "One marriage. One altar. One purpose.");
  assert.equal(home.series.publishedCount, 1);
  assert.equal(home.series.totalDays, 31);
  assert.ok(home.todayDevotion?.id);
  assert.equal(home.links.prayerAltar, "/couples/marriage/prayer");
  assert.equal(home.links.goals, "/couples/marriage/goals?focus=spiritual");

  const series = await growing.listGrowingSeriesForMember(ada);
  assert.equal(series.days.length, 1);
  assert.equal(series.unpublishedRemaining, 30);

  const dayId = home.todayDevotion!.id;
  const opened = await growing.openGrowingDay(ada, dayId);
  assert.equal(opened.completedByMe, false);
  assert.equal(opened.completedBySpouse, false);

  await growing.completeGrowingDay(ada, dayId);
  const afterAda = await growing.openGrowingDay(ada, dayId);
  assert.equal(afterAda.completedByMe, true);
  assert.equal(afterAda.completedBySpouse, false);

  const afterBenView = await growing.openGrowingDay(ben, dayId);
  assert.equal(afterBenView.completedByMe, false);
  assert.equal(afterBenView.completedBySpouse, true);

  await growing.completeGrowingDay(ben, dayId);
  const both = await growing.openGrowingDay(ada, dayId);
  assert.equal(both.completedByMe, true);
  assert.equal(both.completedBySpouse, true);

  await growing.bookmarkGrowingDay(ada, dayId, true);
  await growing.favoriteGrowingDay(ada, dayId, true);
  const bookmarked = await growing.openGrowingDay(ada, dayId);
  assert.equal(bookmarked.bookmarked, true);
  assert.equal(bookmarked.favorite, true);

  const testimony = await growing.saveTestimonyForUser(ada, {
    title: "He answered",
    body: "We prayed and the Lord made a way.",
    category: "answered-prayer",
    privacy: "personal",
  });
  assert.equal(testimony.privacy, "personal");
  const adaList = await growing.listTestimoniesForUser(ada);
  assert.equal(adaList.some((row) => row.id === testimony.id), true);
  const benList = await growing.listTestimoniesForUser(ben);
  assert.equal(benList.some((row) => row.id === testimony.id), false);

  const shared = await growing.saveTestimonyForUser(ada, {
    title: "Shared breakthrough",
    body: "We saw unity restored in our home.",
    category: "marriage-breakthrough",
    privacy: "couple",
  });
  const benShared = await growing.listTestimoniesForUser(ben);
  assert.equal(benShared.some((row) => row.id === shared.id), true);

  const reflection = await growing.saveScriptureReflectionForUser(ada, {
    reference: "Ephesians 5:25-33",
    body: "Private reflection for my own heart.",
    shared: false,
  });
  const scripture = await growing.getScriptureTogether(ben);
  assert.equal(scripture.reflections.some((row) => row.id === reflection.id), false);

  await growing.saveScriptureReflectionForUser(ada, {
    reference: "Ephesians 5:25-33",
    body: "Shared reflection for both of us.",
    shared: true,
  });
  const scriptureShared = await growing.getScriptureTogether(ben);
  assert.equal(scriptureShared.reflections.some((row) => row.shared), true);

  const prefs = await growing.savePrayerAltarPrefs(ada, {
    scheduledTime: "06:30",
    reminderEnabled: true,
  });
  assert.equal(prefs.scheduledTime, "06:30");
  assert.equal(prefs.reminderEnabled, true);

  const prayed = await growing.markPrayedForEntry(ada, "prayer-entry-1");
  assert.equal(prayed.entryId, "prayer-entry-1");

  const invitePayload = readFileSync(new URL("../src/lib/couple-growing-server.ts", import.meta.url), "utf8");
  assert.ok(invitePayload.includes("Your spouse invited you to a marriage devotion."));
  assert.equal(invitePayload.includes("completed your devotion"), false);

  console.info("couples-growing-together.test.ts passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
