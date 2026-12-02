import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  formatGuestShortDate,
  isOverdueGuest,
  isSyntheticGuestRecord,
} from "../src/lib/follow-up-guest-view";

const now = Date.parse("2026-12-03T12:00:00-07:00");

assert.equal(
  isOverdueGuest({ status: "new", submittedAt: "2026-12-01T12:00:00-07:00" }, now),
  true,
);
assert.equal(
  isOverdueGuest({ status: "new", submittedAt: "2026-12-02T18:00:00-07:00" }, now),
  false,
);
assert.equal(
  isOverdueGuest({ status: "contacted", submittedAt: "2026-11-01T12:00:00-07:00" }, now),
  false,
);
assert.equal(isSyntheticGuestRecord({ name: "QA Guest", email: "member@shanahcity.org" }), true);
assert.equal(isSyntheticGuestRecord({ name: "Maria Santos", email: "maria@gmail.com" }), false);
assert.equal(isSyntheticGuestRecord({ name: "Preview", email: "guest-qa@example.com" }), true);
assert.equal(formatGuestShortDate("2026-12-01T19:00:00.000Z"), "Dec 1, 2026");

const groupList = readFileSync("src/components/groups/GroupListItem.tsx", "utf8");
assert.match(groupList, /isFollowUpGroup\(group\) && group\.isMember && !group\.trainingPending/);
assert.match(groupList, /"\/follow-up"/);

const detail = readFileSync("src/components/groups/GroupDetailView.tsx", "utf8");
assert.doesNotMatch(detail, /GuestQueuePanel/);
assert.match(detail, /router\.push\("\/follow-up"\)/);

const nav = readFileSync("src/components/follow-up/FollowUpMinistryNav.tsx", "utf8");
assert.match(nav, /label: "Overview"/);
assert.match(nav, /label: "Guests"/);
assert.match(nav, /label: "Tasks"/);
assert.match(nav, /label: "Callbacks"/);
assert.doesNotMatch(nav, /label: "Directory"/);
assert.match(nav, /Group chat/);
assert.match(nav, /Ministry information/);

const directory = readFileSync("src/components/follow-up/GuestDirectory.tsx", "utf8");
assert.match(directory, /readStoredFilter/);
assert.doesNotMatch(directory, /useState<GuestListFilter>\("new"\)/);
assert.doesNotMatch(directory, /ring-1/);

const guestsApi = readFileSync("src/app/api/guests/route.ts", "utf8");
assert.match(guestsApi, /notes: null/);
assert.match(guestsApi, /canManageFollowUp/);

console.log("follow-up guest view checks passed");
