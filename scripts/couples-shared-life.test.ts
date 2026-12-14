import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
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

const isolated = mkdtempSync(join(tmpdir(), "couples-shared-life-"));
chdir(isolated);

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

async function main() {
  const auth = await import("../src/lib/auth-server");
  const links = await import("../src/lib/stores/couple-link-json");
  const life = await import("../src/lib/couple-shared-life-server");
  const checkIn = await import("../src/lib/couple-check-in-server");
  const goals = await import("../src/lib/couple-marriage-goal-server");
  const dates = await import("../src/lib/couple-date-night-server");
  const calendar = await import("../src/lib/stores/couple-calendar-json");
  const content = await import("../src/lib/couple-content-server");
  const library = await import("../src/lib/couple-content-library");
  const intimacy = await import("../src/lib/couple-intimacy-server");

  const password = "isolated-test-password";
  const make = async (name: string, email: string) =>
    auth.toPublicMember(await auth.createUser({ name, email, password, campusId: "shanah" }));
  const ada = await make("Ada Shared", "ada.shared@shanah-city-qa.invalid");
  const ben = await make("Ben Shared", "ben.shared@shanah-city-qa.invalid");
  const outsider = await make("Outsider Shared", "outsider.shared@shanah-city-qa.invalid");
  const admin = await make("Admin Shared", "admin.shared@shanah-city-qa.invalid");
  const pending = await links.createCoupleLink({ userAId: ada.id, userBId: ben.id, requestedBy: ada.id });
  await links.updateCoupleLinkStatus(pending.id, "active");

  const created = await life.createMemoryForUser(ada, {
    title: "The walk after church",
    caption: "We kept the bulletin.",
    kind: "memory",
    dateKey: "2020-06-15",
    location: "The park",
  });
  const memory = created.items.find((item) => item.title === "The walk after church");
  assert.ok(memory);
  const corrected = await life.updateMemoryForUser(ben, memory.id, { caption: "We kept the bulletin and the hymn sheet." });
  assert.equal(corrected.items.find((item) => item.id === memory.id)?.caption, "We kept the bulletin and the hymn sheet.");
  const photo = await life.attachMemoryMediaForUser(ada, memory.id, "image/png", PNG);
  const readable = await life.readMemoryMediaForUser(ben, photo.id);
  assert.equal(readable.dataBase64, PNG);
  await assert.rejects(() => life.readMemoryMediaForUser(outsider, photo.id), /marriage/);
  await assert.rejects(() => life.listMemoriesForUser(admin, {}), /marriage/);
  await assert.rejects(() => life.listMemoriesForUser(outsider, {}), /marriage/);

  const anniversary = await life.createMemoryForUser(ada, {
    title: "Our anniversary",
    caption: "Private caption that must not be pushed",
    kind: "anniversary",
    dateKey: "2020-06-15",
  });
  const anniversaryId = anniversary.items.find((item) => item.kind === "anniversary")?.id;
  assert.ok(anniversaryId);
  const copy = life.anniversaryReminderCopy(ada.id, anniversaryId, "2026");
  assert.equal(copy.body.includes("Private caption"), false);
  assert.equal(copy.body.includes("Our anniversary"), false);
  await life.setAnniversaryReminderForUser(ada, anniversaryId, false);
  const quiet = await life.sendDueAnniversaryReminders(new Date("2026-06-15T15:00:00.000Z"));
  assert.equal(quiet, 0);

  const exported = await life.exportMemoriesForUser(ada);
  assert.equal(exported.items.some((item) => item.title === "The walk after church"), true);
  assert.equal(JSON.stringify(exported).includes(PNG), false);

  await life.createGratitudeForUser(ada, { body: "His patience on Tuesday", privacy: "personal" });
  await life.createGratitudeForUser(ada, { body: "The meal we cooked", privacy: "shared" });
  const benGratitude = await life.listGratitudeForUser(ben);
  assert.equal(benGratitude.items.some((item) => item.body.includes("patience")), false);
  assert.equal(benGratitude.items.some((item) => item.body.includes("meal")), true);

  await life.saveLoveLanguageForUser(ada, { words: "Time together, unhurried", shareWithSpouse: false });
  const hiddenLanguage = await life.getLoveLanguageForUser(ben);
  assert.equal(hiddenLanguage.partner, null);
  await life.saveLoveLanguageForUser(ada, { words: "Time together, unhurried", shareWithSpouse: true });
  const sharedLanguage = await life.getLoveLanguageForUser(ben);
  assert.equal(sharedLanguage.partner?.words.includes("unhurried"), true);
  assert.equal(sharedLanguage.note.toLowerCase().includes("diagnosis"), true);

  await checkIn.saveCoupleCheckInAnswerForUser(ada, {
    dimension: "support",
    reflection: "I need a quiet evening, and I am not ready to say that yet.",
    shareWithSpouse: false,
    rating: 2,
  });
  const benCheck = await checkIn.getCoupleCheckInForUser(ben);
  assert.equal(JSON.stringify(benCheck.spouseShared).includes("quiet evening"), false);
  assert.equal(JSON.stringify(benCheck).includes("\"rating\""), false);
  const history = await checkIn.listCoupleCheckInHistoryForUser(ben);
  assert.equal(JSON.stringify(history).includes("quiet evening"), false);

  const personal = await goals.createCoupleMarriageGoalForUser(ada, {
    title: "A class I want to take alone",
    category: "personal",
    visibility: "personal",
  });
  const hiddenGoal = personal.goals.find((goal) => goal.title.includes("alone"));
  assert.ok(hiddenGoal);
  const benGoals = await goals.getCoupleMarriageGoalsForUser(ben);
  assert.equal(benGoals.goals.some((goal) => goal.title.includes("alone")), false);
  await goals.updateCoupleMarriageGoalForUser(ada, hiddenGoal.id, { shareAction: "request-share" });
  await goals.updateCoupleMarriageGoalForUser(ben, hiddenGoal.id, { shareAction: "accept-share" });
  const afterConsent = await goals.getCoupleMarriageGoalsForUser(ben);
  assert.equal(afterConsent.goals.some((goal) => goal.title.includes("alone")), true);

  const unconfirmed = await dates.createDateNightPlanForUser(ada, {
    title: "Soup at home",
    dateKey: "2026-07-01",
    time: "19:00",
    addToCalendar: true,
    isSurprise: true,
  });
  assert.notEqual(unconfirmed.plan.status, "surprise_pending");
  const eventsBefore = await calendar.listCoupleCalendarEvents(unconfirmed.coupleLinkId);
  assert.equal(eventsBefore.length, 0);
  const booked = await dates.createDateNightPlanForUser(ada, {
    title: "Soup at home confirmed",
    dateKey: "2026-07-02",
    time: "19:00",
    confirm: true,
  });
  const eventsAfter = await calendar.listCoupleCalendarEvents(booked.coupleLinkId);
  assert.equal(eventsAfter.length, 1);
  const invited = await dates.createDateNightPlanForUser(ada, {
    title: "A surprise walk",
    dateKey: "2026-07-03",
    invite: true,
  });
  assert.equal(invited.plan.status, "surprise_pending");
  assert.equal(invited.plan.invitedUserId, ben.id);

  await assert.rejects(() => content.assertContentEditor(admin), /editors/);
  process.env.ADMIN_BOOTSTRAP_EMAIL = admin.email;
  await content.assertContentEditor(admin);
  await assert.rejects(
    () => content.updateEditorContent(admin.id, "mdev-002", { status: "published" }),
    /pastoral review/,
  );
  const libraryBefore = await (await import("../src/lib/couple-marriage-library-server")).listMarriageLibrary(ada);
  assert.equal(libraryBefore.items.some((item) => item.id === "mdev-001" || item.id === "mdev-002"), false);

  assert.equal(library.INTIMACY_CORNER_ENABLED, false);
  assert.equal(library.libraryReport().byStatus.restricted, 100);
  const corner = await intimacy.getIntimacyCorner(ada);
  assert.equal(corner.enabled, false);
  assert.equal(corner.open, false);

  await links.updateCoupleLinkStatus(pending.id, "declined");
  await assert.rejects(() => life.exportMemoriesForUser(ada), /marriage/);
  await assert.rejects(() => life.listMemoriesForUser(ben, {}), /marriage/);
  await assert.rejects(() => life.readMemoryMediaForUser(ada, photo.id), /marriage/);

  console.log("couples-shared-life.test.ts: OK");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
