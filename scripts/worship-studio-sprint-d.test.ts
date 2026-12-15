import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { worshipStudioMoreLinks, worshipStudioTabs } from "../src/lib/worship-studio-nav";
import { SHANAH_WORSHIP_GROUP_ID } from "../src/lib/choir-group-constants";
import { assertStagingDatabaseUrl, STAGING_DATABASE_MARKERS } from "./lib/assert-staging-database";

/** Planner authorization stays separate from choir Studio tabs. */
const tabs = worshipStudioTabs(SHANAH_WORSHIP_GROUP_ID);
assert.equal(tabs.length, 5);
assert.ok(tabs.every((tab) => !tab.href.startsWith("/worship")), "Primary tabs must not open /worship planner");
assert.ok(tabs.every((tab) => tab.href.includes(`/groups/${SHANAH_WORSHIP_GROUP_ID}`)));

const memberMore = worshipStudioMoreLinks(SHANAH_WORSHIP_GROUP_ID, { isLeader: false });
const leaderMore = worshipStudioMoreLinks(SHANAH_WORSHIP_GROUP_ID, { isLeader: true });
assert.ok(!memberMore.some((item) => item.href === "/worship"));
assert.ok(leaderMore.some((item) => item.id === "planner" && item.href === "/worship"));

const access = readFileSync("src/lib/worship-access-server.ts", "utf8");
assert.match(access, /canAccessWorshipPlanner/);
assert.match(access, /canManageWorshipPlan/);
assert.match(access, /isWorshipGroupLeaderOrAssistant/);
assert.ok(
  /export async function canManageWorshipPlan[\s\S]*isWorshipGroupLeaderOrAssistant/.test(access),
  "Plan management stays leader/assistant scoped",
);

const shell = readFileSync("src/components/groups/choir/studio-shell/WorshipStudioShell.tsx", "utf8");
assert.match(shell, /from "next\/link"/);
assert.match(shell, /worship-studio-tabs/);
assert.ok(!/window\.location|router\.push\(/.test(shell), "Tab nav must stay client Link for audio continuity");

const shellCss = readFileSync("src/components/groups/choir/studio-shell/worship-studio-shell.css", "utf8");
assert.match(shellCss, /Drop legacy page chrome/);
assert.match(shellCss, /html\.dark/);

const premiumCss = readFileSync("src/components/groups/choir/choir-premium.css", "utf8");
assert.ok(!/--choir-gold:\s*#d6a64c/i.test(premiumCss), "Token block must not reintroduce legacy gold wash");

const assignmentCard = readFileSync(
  "src/components/groups/choir/ChoirNextWorshipAssignmentCard.tsx",
  "utf8",
);
assert.ok(!assignmentCard.includes("#d6a64c"), "Assignment CTA must not use legacy gold wash hex");
assert.match(assignmentCard, /--choir-primary/);

const searchRoute = readFileSync("src/app/api/groups/choir-search/route.ts", "utf8");
assert.match(searchRoute, /searchChoirWorkspace/);
assert.ok(!/openai|anthropic|pinecone|algolia/i.test(searchRoute), "No paid AI search service");

const provision = readFileSync("scripts/_staging-worship-qa-provision.ts", "utf8");
assert.match(provision, /assertStagingDatabaseUrl/);
assert.match(provision, /2026-12-20/);
assert.ok(!provision.includes('sundayDate = "2026-12-21"'), "Sunday QA plan must not seed Monday Dec 21");

const cleanup = readFileSync("scripts/_staging-worship-qa-cleanup.ts", "utf8");
assert.match(cleanup, /assertStagingDatabaseUrl/);
assert.match(cleanup, /CORRECT_SUNDAY_DATE = "2026-12-20"/);

assert.throws(() => assertStagingDatabaseUrl(""), /missing/);
assert.throws(
  () => assertStagingDatabaseUrl("postgresql://u:p@ep-red-surf-98807264.neon.tech/neondb"),
  /production|Staging only|soft-flower/i,
);
assert.ok(STAGING_DATABASE_MARKERS.includes("soft-flower"));

const choirComponents = walkFiles("src/components/groups/choir", (name) => name.endsWith(".tsx") || name.endsWith(".css"));
for (const file of choirComponents) {
  const text = readFileSync(file, "utf8");
  assert.ok(!text.includes("#d6a64c"), `legacy gold wash hex remains in ${file}`);
}

console.log("worship-studio-sprint-d.test.ts OK");

function walkFiles(dir: string, predicate: (name: string) => boolean): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(path, predicate));
    else if (predicate(entry.name)) out.push(path);
  }
  return out;
}
