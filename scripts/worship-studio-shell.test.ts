import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  worshipStudioTabs,
  worshipUsesDedicatedMobileChrome,
} from "../src/lib/worship-studio-nav";
import { SHANAH_WORSHIP_GROUP_ID } from "../src/lib/choir-group-constants";

const tabs = worshipStudioTabs(SHANAH_WORSHIP_GROUP_ID);
assert.deepEqual(
  tabs.map((tab) => tab.label),
  ["Home", "Music", "Schedule", "Connect", "More"],
);

assert.equal(worshipUsesDedicatedMobileChrome(`/groups/${SHANAH_WORSHIP_GROUP_ID}`), true);
assert.equal(worshipUsesDedicatedMobileChrome(`/groups/${SHANAH_WORSHIP_GROUP_ID}/music`), true);
assert.equal(worshipUsesDedicatedMobileChrome("/worship"), false);
assert.equal(worshipUsesDedicatedMobileChrome("/worship/service"), false);
assert.equal(worshipUsesDedicatedMobileChrome("/groups/other"), false);
assert.equal(worshipUsesDedicatedMobileChrome("/"), false);

const shell = readFileSync("src/components/groups/choir/studio-shell/WorshipStudioShell.tsx", "utf8");
assert.match(shell, /Back to Shanah City/);
assert.match(shell, /worship-studio-tabs/);
assert.match(shell, /showSearchField/);
assert.match(shell, /Worship Studio/);
assert.match(shell, /data-worship-studio-revision="2"/);

const home = readFileSync("src/components/groups/choir/ChoirGroupDashboard.tsx", "utf8");
assert.match(home, /data-worship-home="studio-v2"/);
assert.match(home, /WorshipStudioToolsGrid/);
assert.match(home, /ChoirHomeNextMoment/);
assert.match(home, /ChoirHomeAssignedMusic/);
assert.match(home, /showSearchField/);
assert.doesNotMatch(home, /ChoirQuickActions/);
assert.doesNotMatch(home, /ChoirUpcomingRehearsal/);

const welcome = readFileSync("src/components/groups/choir/ChoirHomeWelcome.tsx", "utf8");
assert.match(welcome, /Created to Worship/);
assert.doesNotMatch(welcome, /Welcome to Shanah Worship/);

const connect = readFileSync("src/components/groups/choir/ChoirHomeTeamConversation.tsx", "utf8");
assert.match(connect, /Team Connect/);
assert.match(connect, /data-worship-connect-preview="compact"/);
assert.doesNotMatch(connect, /ChatComposer/);

const header = readFileSync("src/components/app/MobileAppHeader.tsx", "utf8");
assert.match(header, /worshipUsesDedicatedMobileChrome/);
const nav = readFileSync("src/components/app/MobileNav.tsx", "utf8");
assert.match(nav, /worshipUsesDedicatedMobileChrome/);

const css = readFileSync("src/components/groups/choir/studio-shell/worship-studio-shell.css", "utf8");
assert.match(css, /#142238/);
assert.match(css, /#20252C|#20252c/i);
assert.match(css, /#FAF9F6|#faf9f6/i);
assert.match(css, /#B49A68|#b49a68/i);
assert.match(css, /#32634F|#32634f/i);
assert.match(css, /html\.dark/);
assert.match(css, /safe-area-inset/);
assert.match(css, /z-index:\s*60/);

console.log("worship-studio-shell.test.ts OK");
