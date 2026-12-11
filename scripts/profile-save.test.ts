import assert from "node:assert/strict";
import {
  automaticCelebrationShare,
  birthdayReminderVisible,
  expressedPrivacyRequest,
} from "../src/lib/birthday-center";
import { profileFieldsDirty, profileSaveState, type ProfileDraft } from "../src/lib/profile-save";

const saved: ProfileDraft = {
  name: "Ama Boateng",
  displayName: "Ama",
  phone: "7205550100",
  birthMonth: "3",
  birthDay: "14",
  notifyBirthday: false,
  minor: false,
};

assert.equal(profileFieldsDirty(saved, saved), false);
assert.equal(profileSaveState({ dirty: false, saving: false, confirmed: false }).disabled, true);
assert.equal(profileSaveState({ dirty: true, saving: false, confirmed: false }).disabled, false);
assert.equal(profileSaveState({ dirty: true, saving: true, confirmed: false }).label, "Saving…");
assert.equal(profileSaveState({ dirty: true, saving: true, confirmed: false }).disabled, true);
assert.equal(profileSaveState({ dirty: false, saving: false, confirmed: true }).confirmation, "Profile saved.");
assert.equal(profileSaveState({ dirty: false, saving: false, confirmed: true }).disabled, true);

const edited = { ...saved, phone: "7205550199" };
assert.equal(profileFieldsDirty(edited, saved), true);
assert.equal(profileFieldsDirty(edited, saved), true, "a failed save keeps the edited draft away from the baseline");
const afterSuccess = profileFieldsDirty(edited, edited);
assert.equal(afterSuccess, false);

assert.equal(profileFieldsDirty({ ...saved, birthDay: "15" }, saved), true);

assert.equal(expressedPrivacyRequest({ celebrationPolicy: "chosen", shareInCommunity: false, isMinor: false }), true);
assert.equal(expressedPrivacyRequest({ celebrationPolicy: "preserved", shareInCommunity: false, isMinor: false }), false);
assert.equal(expressedPrivacyRequest({ celebrationPolicy: "chosen", shareInCommunity: true, isMinor: false }), false);
assert.equal(expressedPrivacyRequest({ celebrationPolicy: "chosen", shareInCommunity: false, isMinor: true }), false);
assert.equal(expressedPrivacyRequest({ celebrationPolicy: "automatic", shareInCommunity: true, isMinor: false, privacyException: true }), true);

const adult = { campusId: "colorado", participationType: "member", isMinor: false, guardianConsent: false, privacyException: false };
assert.equal(automaticCelebrationShare(adult), true);
assert.equal(automaticCelebrationShare({ ...adult, privacyException: true }), false);
assert.equal(automaticCelebrationShare({ ...adult, isMinor: true, guardianConsent: false }), false);
assert.equal(automaticCelebrationShare({ ...adult, isMinor: true, guardianConsent: true }), true);
assert.equal(automaticCelebrationShare({ ...adult, campusId: "accra" }), false);
assert.equal(automaticCelebrationShare({ ...adult, campusId: "online" }), false);
assert.equal(automaticCelebrationShare({ ...adult, participationType: "guest" }), false);

assert.equal(birthdayReminderVisible({ complete: false }), true);
assert.equal(birthdayReminderVisible({ complete: true }), false);
assert.equal(birthdayReminderVisible(null), false);

console.log("profile-save.test.ts OK");
