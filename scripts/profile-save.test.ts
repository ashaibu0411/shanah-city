import assert from "node:assert/strict";
import {
  birthdayReminderVisible,
  initialKeepPrivate,
  shareFromPrivacy,
} from "../src/lib/birthday-center";
import { profileFieldsDirty, profileSaveState, type ProfileDraft } from "../src/lib/profile-save";

const saved: ProfileDraft = {
  name: "Ama Boateng",
  displayName: "Ama",
  phone: "7205550100",
  birthMonth: "3",
  birthDay: "14",
  keepPrivate: true,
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

assert.equal(profileFieldsDirty({ ...saved, keepPrivate: false }, saved), true);
assert.equal(profileFieldsDirty({ ...saved, birthDay: "15" }, saved), true);

assert.equal(initialKeepPrivate({ hasSavedChoice: true, shareInCommunity: false, newEligibleAdult: true }), true);
assert.equal(initialKeepPrivate({ hasSavedChoice: true, shareInCommunity: true, newEligibleAdult: false }), false);
assert.equal(initialKeepPrivate({ hasSavedChoice: false, shareInCommunity: false, newEligibleAdult: true }), false);
assert.equal(initialKeepPrivate({ hasSavedChoice: false, shareInCommunity: false, newEligibleAdult: false }), true);

assert.equal(shareFromPrivacy({
  keepPrivate: true,
  isMinor: false,
  guardianConsent: false,
  campusId: "colorado",
  participationType: "member",
}), false);
assert.equal(shareFromPrivacy({
  keepPrivate: false,
  isMinor: false,
  guardianConsent: false,
  campusId: "colorado",
  participationType: "member",
}), true);
assert.equal(shareFromPrivacy({
  keepPrivate: false,
  isMinor: true,
  guardianConsent: false,
  campusId: "colorado",
  participationType: "member",
}), false);
assert.equal(shareFromPrivacy({
  keepPrivate: false,
  isMinor: true,
  guardianConsent: true,
  campusId: "colorado",
  participationType: "member",
}), true);
assert.equal(shareFromPrivacy({
  keepPrivate: false,
  isMinor: false,
  guardianConsent: false,
  campusId: "accra",
  participationType: "member",
}), false);
assert.equal(shareFromPrivacy({
  keepPrivate: false,
  isMinor: false,
  guardianConsent: false,
  campusId: "online",
  participationType: "member",
}), false);
assert.equal(shareFromPrivacy({
  keepPrivate: false,
  isMinor: false,
  guardianConsent: false,
  campusId: "colorado",
  participationType: "guest",
}), false);

assert.equal(birthdayReminderVisible({ complete: false }), true);
assert.equal(birthdayReminderVisible({ complete: true }), false);
assert.equal(birthdayReminderVisible(null), false);

console.log("profile-save.test.ts OK");
