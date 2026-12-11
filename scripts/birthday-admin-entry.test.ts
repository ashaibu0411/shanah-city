import assert from "node:assert/strict";
import fs from "node:fs";
import {
  birthdayDirectoryMatch,
  birthdayDirectoryStatus,
  birthdayEntryMessage,
  filterBirthdayDirectory,
  nextMissingBirthdayId,
  planAdministrativeBirthday,
  planMemberBirthdayUpdate,
} from "../src/lib/birthday-admin-entry";
import { birthdayReminderVisible as reminderVisible, birthdayPublishingEnabled, parishEligibility } from "../src/lib/birthday-center";
import { collectionEligibility } from "../src/lib/birthday-profile-campaign";

const member = {
  userId: "kwame",
  name: "Kwame Mensah",
  displayName: null,
  email: "kwame@example.com",
  phone: "303-555-0199",
  participationType: "member",
  month: null as number | null,
  day: null as number | null,
};
const ama = { ...member, userId: "ama", name: "Ama Boateng", email: "ama.boateng@example.com", phone: "720-555-0101", month: 12, day: 10 };
const efua = { ...member, userId: "efua", name: "Efua Owusu", email: "efua@example.com", phone: "303-555-0142" };
const guest = { ...member, userId: "guest", name: "Guest Person", participationType: "guest" };

assert.equal(birthdayDirectoryMatch(member, ""), true);
assert.equal(birthdayDirectoryMatch(member, "K"), true);
assert.equal(birthdayDirectoryMatch(member, "Kwame"), true);
assert.equal(birthdayDirectoryMatch(member, "Men"), true);
assert.equal(birthdayDirectoryMatch(member, "Kwame M"), true);
assert.equal(birthdayDirectoryMatch(member, "ensah"), false);
assert.equal(birthdayDirectoryMatch(member, "kwame@"), true);
assert.equal(birthdayDirectoryMatch(member, "303-555-019"), true);
assert.equal(birthdayDirectoryMatch(ama, "720"), true);
assert.equal(birthdayDirectoryMatch(member, "720"), false);
assert.equal(filterBirthdayDirectory([member, ama, guest], "", "all").map((person) => person.userId).join(","), "kwame,ama");
assert.equal(filterBirthdayDirectory([member, ama], "ef", "missing").length, 0);
assert.deepEqual(filterBirthdayDirectory([member, efua], "303", "missing").map((person) => person.userId), ["kwame", "efua"]);
assert.equal(birthdayDirectoryStatus(null, null), "missing");
assert.equal(birthdayDirectoryStatus(3, 14), "completed");
assert.equal(nextMissingBirthdayId([member, efua, ama], "kwame"), "efua");

const added = planAdministrativeBirthday({
  participationType: "member",
  campusId: "colorado",
  current: null,
  month: 3,
  day: 14,
  informationSource: "church_records",
});
assert.equal(added.ok, true);
if (!added.ok) throw new Error("expected a saved birthday");
assert.equal(added.write.month, 3);
assert.equal(added.write.day, 14);
assert.equal(added.write.informationSource, "church_records");
assert.equal(added.write.privacyException, false);
assert.equal(added.audit.previousValue, "missing");
assert.equal(added.audit.newValue, "March 14");
assert.equal(added.audit.action, "birthday_recorded");
assert.equal(reminderVisible({ complete: false }), true);
assert.equal(reminderVisible({ complete: true }), false);
assert.equal(collectionEligibility({
  userId: "kwame",
  campusId: "colorado",
  participationType: "member",
  standing: "active",
  month: added.write.month,
  day: added.write.day,
  privacyException: false,
  pushEnabled: true,
}).ok, false);
assert.equal(parishEligibility({
  userId: "kwame",
  name: "Kwame Mensah",
  campusId: "colorado",
  participationType: "member",
  standing: "active",
  month: 3,
  day: 14,
  shareInCommunity: true,
  notifyInApp: false,
  isMinor: false,
  guardianConsent: false,
  privacyException: false,
}).ok, true);

const correction = planAdministrativeBirthday({
  participationType: "member",
  campusId: "colorado",
  current: { month: 12, day: 10, privacyException: false, isMinor: false, guardianConsent: false, notifyInApp: true, informationSource: "church_records" },
  month: 6,
  day: 2,
  informationSource: "administrative_records",
});
assert.equal(correction.ok, false);
if (correction.ok || correction.reason !== "confirm_correction") throw new Error("expected confirmation");
assert.equal(correction.previous.month, 12);
assert.match(birthdayEntryMessage(correction.reason, correction.previous, { month: 6, day: 2 }), /December 10/);

const confirmed = planAdministrativeBirthday({
  participationType: "member",
  campusId: "colorado",
  current: { month: 12, day: 10, privacyException: true, isMinor: true, guardianConsent: false, notifyInApp: false, celebrationPolicy: "chosen", informationSource: "church_records" },
  month: 6,
  day: 2,
  informationSource: "administrative_records",
  confirmCorrection: true,
});
assert.equal(confirmed.ok, true);
if (!confirmed.ok) throw new Error("expected a confirmed correction");
assert.equal(confirmed.write.privacyException, true);
assert.equal(confirmed.write.guardianConsent, false);
assert.equal(confirmed.write.isMinor, true);
assert.equal(confirmed.write.shareInCommunity, false);
assert.equal(confirmed.write.celebrationPolicy, "chosen");
assert.equal(confirmed.audit.action, "birthday_corrected");
assert.equal(parishEligibility({
  userId: "ama",
  name: "Ama Boateng",
  campusId: "colorado",
  participationType: "member",
  standing: "active",
  month: confirmed.write.month,
  day: confirmed.write.day,
  shareInCommunity: confirmed.write.shareInCommunity,
  notifyInApp: false,
  isMinor: confirmed.write.isMinor,
  guardianConsent: confirmed.write.guardianConsent,
  privacyException: confirmed.write.privacyException,
}).ok, false);

assert.equal(planAdministrativeBirthday({
  participationType: "guest",
  campusId: "colorado",
  current: null,
  month: 1,
  day: 1,
  informationSource: "church_records",
}).ok, false);
assert.equal(planAdministrativeBirthday({
  participationType: "member",
  campusId: "colorado",
  current: null,
  month: 2,
  day: 31,
  informationSource: "church_records",
}).ok, false);
assert.equal(planAdministrativeBirthday({
  participationType: "member",
  campusId: "colorado",
  current: null,
  month: 4,
  day: 4,
  informationSource: "guess",
}).ok, false);

const memberSame = planMemberBirthdayUpdate({
  campusId: "colorado",
  participationType: "member",
  current: { month: 3, day: 14, privacyException: false, isMinor: false, guardianConsent: false, notifyInApp: false, informationSource: "church_records" },
  month: 3,
  day: 14,
});
assert.equal(memberSame.ok, true);
if (!memberSame.ok) throw new Error("expected an unchanged member save");
assert.equal(memberSame.write.informationSource, "church_records");
assert.equal(memberSame.audit, null);

const memberFix = planMemberBirthdayUpdate({
  campusId: "colorado",
  participationType: "member",
  current: { month: 3, day: 14, privacyException: true, isMinor: false, guardianConsent: false, notifyInApp: false, celebrationPolicy: "chosen", informationSource: "church_records" },
  month: 3,
  day: 15,
});
assert.equal(memberFix.ok, true);
if (!memberFix.ok) throw new Error("expected a member correction");
assert.equal(memberFix.write.informationSource, "member_confirmation");
assert.equal(memberFix.write.privacyException, true);
assert.equal(memberFix.write.shareInCommunity, false);
assert.equal(memberFix.audit?.previousValue, "March 14");
assert.equal(memberFix.audit?.newValue, "March 15");

assert.equal(birthdayPublishingEnabled("2026-12-11"), false);
const server = fs.readFileSync("src/lib/birthday-server.ts", "utf8");
const route = fs.readFileSync("src/app/api/admin/birthdays/route.ts", "utf8");
const profile = fs.readFileSync("src/components/auth/MemberProfile.tsx", "utf8");
assert.match(server, /saveAdministrativeBirthday/);
assert.match(server, /cancelPendingBirthdayProfileReminder/);
assert.equal(/sendPush|twilio|whatsapp|nodemailer/i.test(server), false);
assert.match(route, /record-birthday/);
assert.match(route, /confirm_correction/);
assert.match(route, /canManageBirthdays/);
assert.match(profile, /The church office recorded this birthday/);
assert.match(profile, /id="birthday"/);
assert.equal(profile.includes("Keep my birthday private"), false);

console.log("birthday admin entry checks passed");
