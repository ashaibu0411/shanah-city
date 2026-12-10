import assert from "node:assert/strict";
import { kidsLeaderCanManage, kidsWorkspaceAllowed, isKidsMinistryRole } from "../src/lib/kids-team-access";

assert.equal(isKidsMinistryRole("teacher"), true);
assert.equal(isKidsMinistryRole("parent"), false);
assert.equal(kidsWorkspaceAllowed({ isAdmin: true, inGroup: false, profile: null }), true);
assert.equal(kidsWorkspaceAllowed({ isAdmin: false, inGroup: false, profile: { ministryRole: "teacher", accessStatus: "pending", safeguardingLeaderVerifiedAt: undefined } }), false);
assert.equal(kidsWorkspaceAllowed({ isAdmin: false, inGroup: false, profile: { ministryRole: "teacher", accessStatus: "active", safeguardingLeaderVerifiedAt: "2026-01-01" } }), true);
assert.equal(kidsWorkspaceAllowed({ isAdmin: false, inGroup: true, profile: { ministryRole: "teacher", accessStatus: "suspended", safeguardingLeaderVerifiedAt: "2026-01-01" } }), false);
assert.equal(kidsWorkspaceAllowed({ isAdmin: false, inGroup: true, profile: null }), true);
assert.equal(kidsLeaderCanManage({ ministryRole: "leader", accessStatus: "active", safeguardingLeaderVerifiedAt: "2026-01-01" }), true);
assert.equal(kidsLeaderCanManage({ ministryRole: "teacher", accessStatus: "active", safeguardingLeaderVerifiedAt: "2026-01-01" }), false);
assert.equal(kidsLeaderCanManage({ ministryRole: "leader", accessStatus: "pending", safeguardingLeaderVerifiedAt: "2026-01-01" }), false);

console.log("kids team access checks passed");
