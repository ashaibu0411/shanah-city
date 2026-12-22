import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";
import { getGroupDetail, listGroupsForUser } from "@/lib/group-server";
import { isMemberTrainingRequired } from "@/lib/ministry-readiness-server";
import { canAccessWorshipPlanner } from "@/lib/worship-access-server";
import { canAccessKidsMinistry } from "@/lib/kids-access-server";
import { canAccessFrontLiners } from "@/lib/frontliners-access-server";
import { userCanOpenFinanceWorkspace } from "@/lib/finance-team/access-server";
import { getAskShepherdNavPermission } from "@/lib/ask-shepherd-access-server";
import type { PublicMember } from "@/lib/auth-types";
import { CHOIR_HOME, CHOIR_SHORTCUTS, GENERAL_SHORTCUTS, WORKSPACE_SHORTCUTS, groupShortcut, isGroupShortcut, makeShortcutView, type HomeShortcut, type ShortcutUsage } from "@/lib/home-shortcuts";
import { jsonDataDir, jsonDataFile } from "@/lib/json-data-dir";
import { promises as fs } from "node:fs";
import { createHash, randomUUID } from "node:crypto";

async function workspaceAllowed(user: PublicMember, path: string) {
  switch (path) {
    case "/worship": return canAccessWorshipPlanner(user);
    case "/kids-ministry": return canAccessKidsMinistry(user);
    case "/frontliners": return canAccessFrontLiners(user);
    case "/finance": return userCanOpenFinanceWorkspace(user);
    case "/leadership/ask-shepherd": return getAskShepherdNavPermission(user);
    default: return false;
  }
}

async function memberShortcut(user: PublicMember, path: string) {
  const groupId = path.split("/")[2]!;
  const group = await getGroupDetail(groupId, user.id);
  if (!group?.isMember || await isMemberTrainingRequired(user.id, group)) return null;
  if (isGroupShortcut(path)) return groupShortcut(group);
  return groupId === "group-choir" ? CHOIR_SHORTCUTS.find(item => item.path === path) ?? null : null;
}

/** Each write is independently authorized; the group page and workspace still enforce their own access. */
export async function resolveHomeShortcut(user: PublicMember, path: string): Promise<HomeShortcut | null> {
  const general = GENERAL_SHORTCUTS.find(item => item.path === path);
  if (general) return general;
  if (isGroupShortcut(path) || CHOIR_SHORTCUTS.some(item => item.path === path)) return memberShortcut(user, path);
  const workspace = WORKSPACE_SHORTCUTS.find(item => item.path === path);
  return workspace && await workspaceAllowed(user, path) ? workspace : null;
}

async function catalog(user: PublicMember): Promise<HomeShortcut[]> {
  const [groups, workspaces] = await Promise.all([
    listGroupsForUser(user.id, { mine: true }),
    Promise.all(WORKSPACE_SHORTCUTS.map(async item => await workspaceAllowed(user, item.path) ? item : null)),
  ]);
  const memberships = await Promise.all(groups.filter(group => group.isMember).map(async group =>
    await isMemberTrainingRequired(user.id, group) ? null : groupShortcut(group)));
  const joined = memberships.filter((item): item is HomeShortcut => item !== null).sort((a,b) =>
    Number(b.path === CHOIR_HOME) - Number(a.path === CHOIR_HOME) || a.label.localeCompare(b.label));
  return [...joined, ...(joined.some(item => item.path === CHOIR_HOME) ? CHOIR_SHORTCUTS : []),
    ...workspaces.filter((item): item is HomeShortcut => item !== null), ...GENERAL_SHORTCUTS];
}

function localFile(userId: string) {
  return jsonDataFile("home-shortcuts-" + createHash("sha256").update(userId).digest("hex") + ".json");
}

async function readLocal(userId: string): Promise<ShortcutUsage[]> {
  try {
    const raw = JSON.parse(await fs.readFile(localFile(userId), "utf8")) as Array<{ path: string; pinnedAt: string | null; visits: number; lastVisitedAt: string | null }>;
    return raw.map(row => ({ ...row, pinnedAt: row.pinnedAt ? new Date(row.pinnedAt) : null, lastVisitedAt: row.lastVisitedAt ? new Date(row.lastVisitedAt) : null }));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

type ShortcutAction = "pin" | "unpin" | "visit";
const localQueues = new Map<string, Promise<void>>();

async function writeLocal(userId: string, path: string, action: ShortcutAction) {
  const previous = localQueues.get(userId) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(async () => {
    const rows = await readLocal(userId);
    let row = rows.find(item => item.path === path);
    if (!row) { row = { path, pinnedAt: null, visits: 0, lastVisitedAt: null }; rows.push(row); }
    const now = new Date();
    if (action === "visit") { row.visits++; row.lastVisitedAt = now; }
    else row.pinnedAt = action === "pin" ? now : null;
    await fs.mkdir(jsonDataDir(), { recursive: true });
    const tmp = localFile(userId) + "." + randomUUID() + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(rows), { mode: 0o600 });
    await fs.rename(tmp, localFile(userId));
  });
  localQueues.set(userId, next);
  try { await next; } finally { if (localQueues.get(userId) === next) localQueues.delete(userId); }
}

export async function getHomeShortcutView(user: PublicMember) {
  const [options, rows] = await Promise.all([
    catalog(user),
    useDatabase() ? prisma.memberHomeShortcut.findMany({ where: { userId: user.id } }) : readLocal(user.id),
  ]);
  return makeShortcutView(options, rows);
}

export async function changeHomeShortcut(userId: string, path: string, action: ShortcutAction) {
  if (!useDatabase()) return writeLocal(userId, path, action);
  const now = new Date();
  if (action === "unpin") {
    await prisma.memberHomeShortcut.updateMany({ where: { userId, path }, data: { pinnedAt: null } });
    return;
  }
  await prisma.memberHomeShortcut.upsert({
    where: { userId_path: { userId, path } },
    create: { userId, path, ...(action === "pin" ? { pinnedAt: now } : { visits: 1, lastVisitedAt: now }) },
    update: action === "pin" ? { pinnedAt: now } : { visits: { increment: 1 }, lastVisitedAt: now },
  });
}
