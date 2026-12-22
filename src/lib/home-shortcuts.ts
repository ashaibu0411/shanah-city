/** Canonical, non-content route allowlist. Never store queries, fragments, names or URLs supplied by clients. */
export const CHOIR_HOME = "/groups/group-choir";
export type HomeShortcut = { path: string; label: string; iconPath: string; ministry?: boolean; trackable: boolean };
export type ShortcutUsage = { path: string; pinnedAt: Date | null; visits: number; lastVisitedAt: Date | null };
export type ShortcutView = { options: HomeShortcut[]; pinned: HomeShortcut[]; suggested: HomeShortcut[]; recent: HomeShortcut[] };

export const GENERAL_SHORTCUTS: HomeShortcut[] = [
  { path: "/devotions", label: "Devotions", iconPath: "/devotions", trackable: true },
  { path: "/calendar", label: "Church Calendar", iconPath: "/calendar", trackable: true },
  { path: "/messages", label: "Messages", iconPath: "/messages", trackable: true },
  { path: "/meetings", label: "Ministry Meetings", iconPath: "/meetings", trackable: true },
  { path: "/community", label: "Community", iconPath: "/community", trackable: true },
  { path: "/spiritual-resources", label: "Spiritual Resources", iconPath: "/devotions", trackable: true },
  { path: "/live", label: "Watch Live", iconPath: "/live", trackable: true },
  { path: "/sermons", label: "Sermons", iconPath: "/live", trackable: true },
  { path: "/check-in", label: "Check-in", iconPath: "/check-in", trackable: true },
  { path: "/give", label: "Give", iconPath: "/give", trackable: false },
];

export const WORKSPACE_SHORTCUTS: HomeShortcut[] = [
  { path: "/worship", label: "Worship Planner", iconPath: "/groups", ministry: true, trackable: true },
  { path: "/kids-ministry", label: "Kids Ministry Workspace", iconPath: "/groups", ministry: true, trackable: true },
  { path: "/frontliners", label: "Frontliners", iconPath: "/groups", ministry: true, trackable: true },
  { path: "/finance", label: "Finance Workspace", iconPath: "/give", trackable: false },
  { path: "/leadership/ask-shepherd", label: "Ask Shepherd", iconPath: "/devotions", trackable: false },
];

export const CHOIR_SHORTCUTS: HomeShortcut[] = [
  { path: CHOIR_HOME + "/my-schedule", label: "My Choir Schedule", iconPath: "/calendar", ministry: true, trackable: true },
  { path: CHOIR_HOME + "/calendar", label: "Worship Calendar", iconPath: "/calendar", ministry: true, trackable: true },
  { path: CHOIR_HOME + "/setlists", label: "Worship Setlists", iconPath: "/groups", ministry: true, trackable: true },
];

export function isGroupShortcut(path: string) {
  return /^\/groups\/[A-Za-z0-9_-]{1,100}$/.test(path);
}

export function shortcutPath(path: unknown): string | null {
  if (typeof path !== "string" || path.length > 150) return null;
  if (isGroupShortcut(path) || [...GENERAL_SHORTCUTS, ...WORKSPACE_SHORTCUTS, ...CHOIR_SHORTCUTS].some(item => item.path === path)) return path;
  return null;
}

export function isTrackableShortcutPath(path: string) {
  return isGroupShortcut(path) || [...GENERAL_SHORTCUTS, ...WORKSPACE_SHORTCUTS, ...CHOIR_SHORTCUTS].some(item => item.path === path && item.trackable);
}

export function groupShortcut(group: { id: string; name: string }): HomeShortcut | null {
  const path = "/groups/" + group.id;
  return isGroupShortcut(path) ? { path, label: group.name, iconPath: "/groups", ministry: true, trackable: true } : null;
}

/** Joins against the current authorized catalog, never the historical stored labels. */
export function makeShortcutView(options: HomeShortcut[], rows: ShortcutUsage[], now = Date.now()): ShortcutView {
  const byPath = new Map(rows.map(row => [row.path, row]));
  const last = (item: HomeShortcut) => byPath.get(item.path)?.lastVisitedAt?.getTime() ?? 0;
  const fresh = (item: HomeShortcut) => item.trackable && last(item) > now - 30 * 86400_000;
  const pinned = options.filter(item => byPath.get(item.path)?.pinnedAt != null)
    .sort((a,b) => byPath.get(b.path)!.pinnedAt!.getTime() - byPath.get(a.path)!.pinnedAt!.getTime());
  const pinnedPaths = new Set(pinned.map(item => item.path));
  const available = options.filter(item => !pinnedPaths.has(item.path));
  const frequent = available.filter(fresh).sort((a,b) => (byPath.get(b.path)?.visits ?? 0) - (byPath.get(a.path)?.visits ?? 0) || last(b) - last(a));
  const suggested = [...frequent, ...available.filter(item => item.ministry && !frequent.some(other => other.path === item.path))]
    .slice(0, Math.max(0, 3 - Math.min(pinned.length, 3)));
  const shown = new Set([...pinned, ...suggested].map(item => item.path));
  const recent = options.filter(item => fresh(item) && !shown.has(item.path)).sort((a,b) => last(b)-last(a)).slice(0, 2);
  return { options, pinned, suggested, recent };
}
