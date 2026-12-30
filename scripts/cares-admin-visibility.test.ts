import assert from "node:assert/strict";
import { caresActorMayManage, caresOverseerMayView } from "../src/lib/cares-admin-access.ts";
import { CARES_GROUP_ID, isPrivateCaresGroup } from "../src/lib/cares-workspace.ts";
import { CHURCH_MINISTRY_GROUPS, getSignupMinistryGroups, STAFF_MANAGED_GROUP_IDS } from "../src/lib/church-groups.ts";

const signedOut = {
  signedIn: false,
  isMember: false,
  isLeader: false,
  isAssistant: false,
  isAdminGroup: false,
  isSeniorPastor: false,
};

assert.equal(caresOverseerMayView(signedOut), false);
assert.equal(caresOverseerMayView({ ...signedOut, signedIn: true }), false);
assert.equal(caresOverseerMayView({ ...signedOut, signedIn: true, isMember: true }), true);
assert.equal(caresOverseerMayView({ ...signedOut, signedIn: true, isLeader: true }), true);
assert.equal(caresOverseerMayView({ ...signedOut, signedIn: true, isAssistant: true }), true);
assert.equal(caresOverseerMayView({ ...signedOut, signedIn: true, isAdminGroup: true }), true);
assert.equal(caresOverseerMayView({ ...signedOut, signedIn: true, isSeniorPastor: true }), true);
assert.equal(caresOverseerMayView({ ...signedOut, signedIn: false, isAdminGroup: true, isSeniorPastor: true }), false);

assert.equal(caresActorMayManage({ isLeader: false, isAssistant: false, isAdminGroup: false, isSeniorPastor: false }), false);
assert.equal(caresActorMayManage({ isLeader: true, isAssistant: false, isAdminGroup: false, isSeniorPastor: false }), true);
assert.equal(caresActorMayManage({ isLeader: false, isAssistant: true, isAdminGroup: false, isSeniorPastor: false }), true);
assert.equal(caresActorMayManage({ isLeader: false, isAssistant: false, isAdminGroup: true, isSeniorPastor: false }), true);
assert.equal(caresActorMayManage({ isLeader: false, isAssistant: false, isAdminGroup: false, isSeniorPastor: true }), true);

assert.equal(STAFF_MANAGED_GROUP_IDS.has(CARES_GROUP_ID), false);
assert.equal(getSignupMinistryGroups().some(group => group.id === CARES_GROUP_ID), false);
const cares = CHURCH_MINISTRY_GROUPS.find(group => group.id === CARES_GROUP_ID);
assert.ok(cares);
assert.equal(isPrivateCaresGroup(cares), true);
assert.equal(cares.visibility, "private");
assert.equal(cares.requiresApproval, true);
assert.equal(cares.signupVisible, false);

console.log("Shanah Cares overseer visibility, manage rights, signup hiding and staff-scope isolation passed");
