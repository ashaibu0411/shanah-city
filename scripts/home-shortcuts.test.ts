import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHOIR_HOME, CHOIR_SHORTCUTS, GENERAL_SHORTCUTS, WORKSPACE_SHORTCUTS, groupShortcut, isTrackableShortcutPath, makeShortcutView, shortcutPath, type ShortcutUsage } from "../src/lib/home-shortcuts";

const choir = groupShortcut({ id: "group-choir", name: "Shanah Worship" })!;
const youth = groupShortcut({ id: "group-youth", name: "Youth Ministry" })!;
const now = Date.parse("2026-12-22T19:00:00Z");
const today = new Date(now - 1000);
const yesterday = new Date(now - 86400_000);
const devotions = GENERAL_SHORTCUTS.find(item => item.path === "/devotions")!;
const calendar = GENERAL_SHORTCUTS.find(item => item.path === "/calendar")!;
const messages = GENERAL_SHORTCUTS.find(item => item.path === "/messages")!;
const finance = WORKSPACE_SHORTCUTS.find(item => item.path === "/finance")!;
const catalog = [choir, ...CHOIR_SHORTCUTS, youth, devotions, calendar, messages, finance];
const initial = makeShortcutView(catalog, [], now);
assert.deepEqual(initial.suggested.map(item => item.path), [CHOIR_HOME, CHOIR_HOME + "/my-schedule", CHOIR_HOME + "/calendar"]);
assert.equal(initial.pinned.length, 0);
const rows: ShortcutUsage[] = [
  { path: choir.path, pinnedAt: today, visits: 10, lastVisitedAt: today },
  { path: calendar.path, pinnedAt: yesterday, visits: 2, lastVisitedAt: yesterday },
  { path: devotions.path, pinnedAt: null, visits: 8, lastVisitedAt: yesterday },
  { path: messages.path, pinnedAt: null, visits: 1, lastVisitedAt: today },
  { path: finance.path, pinnedAt: null, visits: 500, lastVisitedAt: today },
  { path: youth.path, pinnedAt: null, visits: 100, lastVisitedAt: new Date(now - 40 * 86400_000) },
];
const view = makeShortcutView(catalog, rows, now);
assert.deepEqual(view.pinned.map(item => item.path), [choir.path, calendar.path]);
assert.deepEqual(view.suggested.map(item => item.path), [devotions.path]);
assert.deepEqual(view.recent.map(item => item.path), [messages.path]);
const revoked = makeShortcutView([devotions, messages], rows, now);
assert.equal(revoked.pinned.length, 0);
assert.ok(![...revoked.options,...revoked.pinned,...revoked.suggested,...revoked.recent].some(item => item.path === choir.path || item.path === finance.path));
const noChoir = makeShortcutView([devotions, youth], [], now);
assert.deepEqual(noChoir.suggested.map(item => item.path), [youth.path]);
for (const invalid of ["https://evil.example", "//bad", "/groups/group-choir?tab=secret", "/groups/group-choir/notes", "/groups/x/../finance", "/groups/%2f", "/marriage/case/123", "/admin", null, 123]) assert.equal(shortcutPath(invalid), null);
assert.equal(shortcutPath(CHOIR_HOME + "/my-schedule"), CHOIR_HOME + "/my-schedule");
assert.equal(isTrackableShortcutPath("/finance"), false);
assert.equal(isTrackableShortcutPath("/leadership/ask-shepherd"), false);
assert.equal(isTrackableShortcutPath("/give"), false);
assert.equal(isTrackableShortcutPath("/groups/group-choir"), true);

const route = readFileSync("src/app/api/home/shortcuts/route.ts", "utf8");
assert.match(route, /getUserFromSession/);
assert.match(route, /resolveHomeShortcut\(user, path\)/);
assert.match(route, /changeHomeShortcut\(user.id, path, action\)/);
assert.match(route, /private, no-store/);
const server = readFileSync("src/lib/home-shortcuts-server.ts", "utf8");
assert.match(server, /!group\?\.isMember \|\| await isMemberTrainingRequired/);
assert.match(server, /userCanOpenFinanceWorkspace\(user\)/);
assert.match(server, /where: \{ userId: user.id \}/);
for (const suffix of ["Mobile", "Desktop"]) {
  const source = readFileSync("src/components/home/premium/PremiumHome" + suffix + ".tsx", "utf8");
  assert.match(source, /<MyHomeShortcuts \/>/);
  assert.match(source, /<HomeQuickAccess \/>/);
  assert.match(source, /<AppHomePromos>/);
}
console.log("home-shortcuts.test.ts: OK (ranking, membership filtering, safe paths, private visits and preserved homepage)");
