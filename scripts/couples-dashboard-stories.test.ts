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

const isolated = mkdtempSync(join(tmpdir(), "marriage-dashboard-"));
chdir(isolated);

async function main() {
  const auth = await import("../src/lib/auth-server");
  const links = await import("../src/lib/stores/couple-link-json");
  const groups = await import("../src/lib/stores/group-json");
  const studio = await import("../src/lib/couple-love-studio-server");
  const dashboard = await import("../src/lib/couple-dashboard-server");
  const stories = await import("../src/lib/couple-stories-server");
  const notes = await import("../src/lib/couple-love-note-server");
  const calendar = await import("../src/lib/couple-calendar-server");

  const password = "isolated-test-password";
  const make = async (name: string, email: string) => auth.toPublicMember(await auth.createUser({ name, email, password, campusId: "shanah" }));
  const editor = await make("Editor Dash", "editor.dash@shanah-city-qa.invalid");
  process.env.ADMIN_BOOTSTRAP_EMAIL = editor.email;
  await studio.ensureLoveStudioTemplates();
  await studio.ensureLoveStudioTemplates();
  const first = (await studio.listLoveStudioForEditor(editor)).templates;
  assert.equal(first.length, 190);
  assert.equal(new Set(first.map((item) => item.slug)).size, 190);
  await studio.updateLoveStudioTemplate(editor, first[0].slug, { message: "an editorial revision that must remain" });
  await studio.ensureLoveStudioTemplates();
  const second = (await studio.listLoveStudioForEditor(editor)).templates;
  assert.equal(second.find((item) => item.slug === first[0].slug)?.message, "an editorial revision that must remain");
  assert.equal(second.length, 190);

  const ada = await make("Ada Dash", "ada.dash@shanah-city-qa.invalid");
  const ben = await make("Ben Dash", "ben.dash@shanah-city-qa.invalid");
  const outsider = await make("Outsider Dash", "outsider.dash@shanah-city-qa.invalid");
  const cara = await make("Cara Dash", "cara.dash@shanah-city-qa.invalid");
  await groups.grantGroupMembership("group-shanah-power-couples", ada.id);
  await groups.grantGroupMembership("group-shanah-power-couples", ben.id);
  await groups.grantGroupMembership("group-shanah-power-couples", cara.id);

  const unlinked = await dashboard.getMarriageDashboard(outsider);
  assert.equal(unlinked.linked, false);
  assert.equal(unlinked.activities.length, 0);
  await assert.rejects(() => stories.listLoveStories(outsider), /Power Couples/);

  const pending = await links.createCoupleLink({ userAId: ada.id, userBId: ben.id, requestedBy: ada.id });
  const empty = await dashboard.getMarriageDashboard(ada);
  assert.equal(empty.linked, false);

  await links.updateCoupleLinkStatus(pending.id, "active");
  await links.updateCoupleAnniversary(pending.id, "2016-06-14");
  const fresh = await dashboard.getMarriageDashboard(ada);
  assert.equal(fresh.linked, true);
  assert.ok(fresh.activities.every((item) => item.href === "/couples/marriage/calendar"));
  assert.ok(fresh.marriedLabel?.includes("year"));
  assert.equal(fresh.academy.preparing, true);
  assert.equal(JSON.stringify(fresh).includes("God's Design"), false);

  await notes.sendCoupleLoveNoteForUser(ben, { body: "a private note for ada only", noteType: "romance" });
  const withNote = await dashboard.getMarriageDashboard(ada);
  assert.ok(withNote.activities.some((item) => item.href === "/couples/marriage/love-notes"));
  assert.equal(withNote.loveSpace.notes > 0, true);

  const template = (await studio.listLoveStudioForMember(ben)).templates[0];
  await studio.sendLoveStudioCard(ben, { templateSlug: template.slug, message: "a studio card ada should open", recipientName: "Ada" });
  const withCard = await dashboard.getMarriageDashboard(ada);
  assert.ok(withCard.loveSpace.studio > 0);
  assert.equal(JSON.stringify(withCard).includes("a studio card ada should open"), false);

  await calendar.createCoupleCalendarEventForUser(ada, {
    title: "Dinner on Friday",
    category: "date-night",
    dateKey: "2026-12-20",
    time: "18:30",
    allDay: false,
  });
  const withPlan = await dashboard.getMarriageDashboard(ada);
  assert.ok(withPlan.activities.some((item) => item.label.includes("Dinner on Friday")));

  await dashboard.saveDashboardLayout(ada, { hidden: ["stories"], order: ["future", "grow", "challenge", "love-space", "make-time", "stories"] });
  const adaLayout = await dashboard.getMarriageDashboard(ada);
  const benLayout = await dashboard.getMarriageDashboard(ben);
  assert.equal(adaLayout.layout.hidden.includes("stories"), true);
  assert.equal(benLayout.layout.hidden.includes("stories"), false);
  assert.equal(adaLayout.activities.some((item) => item.href === "/couples/marriage/love-notes"), true);

  const quiet = await stories.listLoveStories(ada);
  assert.equal(quiet.stories.length, 0);
  await stories.saveLoveStoryDraft(ada, { draft: { introduction: "We met after choir", tagline: "Still choosing each other", sections: [{ id: "s1", title: "How We Met", body: "A Wednesday rehearsal." }] } });
  const leader = await stories.listStoriesForLeader(editor);
  assert.equal(JSON.stringify(leader).includes("We met after choir"), false);
  assert.equal((await stories.listLoveStories(ben)).stories.length, 0);
  await stories.submitLoveStory(ada);
  await stories.approveLoveStory(ada);
  assert.equal((await stories.listLoveStories(ben)).stories.length, 0);
  await stories.approveLoveStory(ben);
  const published = await stories.listLoveStories(ada);
  assert.equal(published.stories.length, 1);
  assert.equal(published.stories[0].names.includes("Ada Dash"), true);
  const opened = await stories.openLoveStory(ben, published.stories[0].id);
  assert.equal(opened.introduction, "We met after choir");
  await assert.rejects(() => stories.openLoveStory(outsider, published.stories[0].id), /Power Couples/);

  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  await assert.rejects(() => stories.saveLoveStoryMedia(ada, { album: "Our Wedding", caption: "Porch", alt: "The two of us", takenOn: "", dataBase64: jpeg.toString("base64"), peopleConsent: false }), /permission/);
  const photo = await stories.saveLoveStoryMedia(ada, { album: "Our Wedding", caption: "Porch", alt: "The two of us", takenOn: "2016-06-14", dataBase64: jpeg.toString("base64"), peopleConsent: true });
  await stories.readLoveStoryMedia(ada, photo.id);
  await assert.rejects(() => stories.readLoveStoryMedia(cara, photo.id), /not found/);
  await stories.submitLoveStory(ada);
  await stories.approveLoveStory(ada);
  await stories.approveLoveStory(ben);
  await stories.readLoveStoryMedia(cara, photo.id);

  await stories.unpublishLoveStory(ada);
  assert.equal((await stories.listLoveStories(ben)).stories.length, 0);
  await assert.rejects(() => stories.readLoveStoryMedia(cara, photo.id), /not found/);
  const { removeCoupleLink } = await import("../src/lib/couple-link-server");
  await removeCoupleLink(ada, pending.id);
  const again = await links.createCoupleLink({ userAId: ada.id, userBId: ben.id, requestedBy: ada.id });
  await links.updateCoupleLinkStatus(again.id, "active");
  assert.equal((await stories.listLoveStories(ada)).stories.length, 0);

  console.info("dashboard and stories tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
