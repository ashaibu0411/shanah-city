import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { worshipStudioMoreLinks, worshipStudioTabs } from "../src/lib/worship-studio-nav";
import { SHANAH_WORSHIP_GROUP_ID } from "../src/lib/choir-group-constants";

const tabs = worshipStudioTabs(SHANAH_WORSHIP_GROUP_ID);
assert.deepEqual(
  tabs.map((tab) => tab.id),
  ["home", "music", "schedule", "connect", "more"],
);
assert.ok(tabs.every((tab) => !tab.href.startsWith("/worship")), "Planner stays off primary tabs");

const leaderMore = worshipStudioMoreLinks(SHANAH_WORSHIP_GROUP_ID, { isLeader: true });
const memberMore = worshipStudioMoreLinks(SHANAH_WORSHIP_GROUP_ID, { isLeader: false });
assert.ok(leaderMore.some((item) => item.id === "planner" && item.href === "/worship"));
assert.ok(!memberMore.some((item) => item.id === "planner"));

const css = readFileSync("src/components/groups/choir/choir-premium.css", "utf8");
assert.match(css, /--choir-page:\s*#faf9f6/i);
assert.match(css, /html\.dark \.choir-group-home/);
assert.match(css, /--choir-gold:\s*#b49a68/i);
assert.match(css, /--choir-primary:\s*#32634f/i);
assert.ok(!/--choir-gold:\s*#d6a64c/i.test(css), "Token block must not use legacy gold wash");

const searchRoute = readFileSync("src/app/api/groups/choir-search/route.ts", "utf8");
assert.match(searchRoute, /searchChoirWorkspace/);

const searchPage = readFileSync("src/components/groups/choir/studio-shell/WorshipSearchPage.tsx", "utf8");
assert.match(searchPage, /choir-search/);
assert.match(searchPage, /First-character matching/);

console.log("worship-studio-sprint-c.test.ts OK");
