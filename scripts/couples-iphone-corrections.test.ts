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

chdir(mkdtempSync(join(tmpdir(), "couples-iphone-")));

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

async function main() {
  const auth = await import("../src/lib/auth-server");
  const links = await import("../src/lib/stores/couple-link-json");
  const portraits = await import("../src/lib/couple-shared-portrait-server");
  const dates = await import("../src/lib/couple-date-night-server");
  const calendar = await import("../src/lib/stores/couple-calendar-json");
  const paths = await import("../src/lib/couples-hub-paths");
  const marriage = await import("../src/lib/couple-marriage-library-server");

  assert.equal(paths.couplesUsesDedicatedMobileChrome("/couples/marriage"), true);
  assert.equal(paths.couplesUsesDedicatedMobileChrome("/groups/group-shanah-power-couples"), true);
  assert.equal(paths.couplesUsesDedicatedMobileChrome("/devotions"), false);

  const password = "isolated-test-password";
  const make = async (name: string, email: string) =>
    auth.toPublicMember(await auth.createUser({ name, email, password, campusId: "shanah" }));
  const ada = await make("Ada Phone", "ada.phone@shanah-city-qa.invalid");
  const ben = await make("Ben Phone", "ben.phone@shanah-city-qa.invalid");
  const outsider = await make("Out Phone", "out.phone@shanah-city-qa.invalid");
  const pending = await links.createCoupleLink({ userAId: ada.id, userBId: ben.id, requestedBy: ada.id });
  await links.updateCoupleLinkStatus(pending.id, "active");

  const file = new File([Buffer.from(PNG, "base64")], "us.png", { type: "image/png" });
  await portraits.saveCoupleSharedPortrait(ada, file, 40, 30);
  const seen = await portraits.getCoupleSharedPortrait(ben);
  assert.equal(seen?.dataBase64, PNG);
  assert.equal(seen?.focalX, 40);
  await portraits.focusCoupleSharedPortrait(ben, 55, 20);
  assert.equal((await portraits.getCoupleSharedPortrait(ada))?.focalY, 20);
  const framed = await portraits.focusCoupleSharedPortrait(ada, 62, 28, 1.4, "custom");
  assert.equal(framed.zoom, 1.4);
  assert.equal(framed.displayMode, "custom");
  assert.equal(framed.dataBase64, PNG);
  const restored = await portraits.getCoupleSharedPortrait(ben);
  assert.equal(restored?.focalX, 62);
  assert.equal(restored?.zoom, 1.4);
  assert.equal(restored?.displayMode, "custom");
  const fresh = await portraits.saveCoupleSharedPortrait(ben, file);
  assert.equal(fresh.displayMode, "fit");
  assert.equal(fresh.zoom, 1);
  assert.equal((await portraits.getCoupleSharedPortrait(ada))?.displayMode, "fit");
  await assert.rejects(() => portraits.getCoupleSharedPortrait(outsider), /marriage/);
  await portraits.deleteCoupleSharedPortrait(ada);
  assert.equal(await portraits.getCoupleSharedPortrait(ben), null);

  const plan = await dates.createDateNightPlanForUser(ada, {
    title: "Dinner",
    dateKey: "2026-08-20",
    time: "19:00",
    addToCalendar: true,
    isSurprise: true,
  });
  assert.notEqual(plan.plan.status, "surprise_pending");
  assert.equal((await calendar.listCoupleCalendarEvents(plan.coupleLinkId)).length, 0);

  const library = await marriage.listMarriageLibrary(ada);
  assert.equal(library.items.some((item) => item.id === "mdev-001"), false);

  console.log("couples-iphone-corrections.test.ts: OK");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
