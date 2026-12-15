import { promises as fs } from "node:fs";
import path from "node:path";
import { COUPLE_NOTIFY_CATEGORIES, type CoupleNotifyCategory } from "@/lib/couple-notify-types";
import { prisma } from "@/lib/db";
import { getVapidPublicKey, isPushConfigured, sendPushToUsersWithPushEnabled } from "@/lib/push-server";
import { useDatabase } from "@/lib/use-database";

export { COUPLE_NOTIFY_CATEGORIES };
export type { CoupleNotifyCategory };

export type CoupleNotifyPrefs = {
  devicePush: boolean;
  categories: Record<CoupleNotifyCategory, boolean>;
  quietEnabled: boolean;
  quietStart: string;
  quietEnd: string;
};

const DEFAULTS: Record<CoupleNotifyCategory, boolean> = {
  loveNotes: true,
  calendar: true,
  games: true,
  dailyInvite: true,
  dailyReminder: true,
  dateNight: true,
  memories: true,
  checkIn: true,
  goals: true,
  prayer: true,
  gratitude: true,
  anniversary: true,
  devotionReminder: false,
  academy: true,
  stories: true,
};

const FILE = path.join(process.cwd(), "data", "couple-notify-prefs.json");

type Stored = {
  devicePush: boolean;
  categories: Partial<Record<CoupleNotifyCategory, boolean>>;
  quietEnabled: boolean;
  quietStart: string;
  quietEnd: string;
};

function defaults(): CoupleNotifyPrefs {
  return {
    devicePush: true,
    categories: { ...DEFAULTS },
    quietEnabled: false,
    quietStart: "22:00",
    quietEnd: "07:00",
  };
}

export function defaultCoupleNotifyPrefs() {
  return defaults();
}

function clock(value: string, fallback: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;
}

function merge(stored?: Partial<Stored> | null): CoupleNotifyPrefs {
  const base = defaults();
  if (!stored) return base;
  const categories = { ...base.categories };
  for (const item of COUPLE_NOTIFY_CATEGORIES) {
    const value = stored.categories?.[item.id];
    if (typeof value === "boolean") categories[item.id] = value;
  }
  return {
    devicePush: stored.devicePush !== false,
    categories,
    quietEnabled: stored.quietEnabled === true,
    quietStart: clock(String(stored.quietStart ?? ""), base.quietStart),
    quietEnd: clock(String(stored.quietEnd ?? ""), base.quietEnd),
  };
}

export function categoryForCoupleKind(kind: string): CoupleNotifyCategory | null {
  if (kind === "love-note" || kind.startsWith("love-studio")) return "loveNotes";
  if (kind.startsWith("calendar")) return "calendar";
  if (kind.startsWith("game")) return "games";
  if (kind === "daily-invite") return "dailyInvite";
  if (kind === "daily-reminder") return "dailyReminder";
  if (kind.startsWith("date")) return "dateNight";
  if (kind === "memory") return "memories";
  if (kind === "check-in") return "checkIn";
  if (kind.startsWith("goal")) return "goals";
  if (kind === "prayer") return "prayer";
  if (kind === "gratitude") return "gratitude";
  if (kind === "anniversary") return "anniversary";
  if (kind === "devotion-reminder") return "devotionReminder";
  if (kind.startsWith("academy")) return "academy";
  if (kind.startsWith("stories")) return "stories";
  return null;
}

export function isQuietHour(now: Date, prefs: Pick<CoupleNotifyPrefs, "quietEnabled" | "quietStart" | "quietEnd">, timeZone = "America/Denver") {
  if (!prefs.quietEnabled) return false;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  const current = hour * 60 + minute;
  const [startHour, startMinute] = prefs.quietStart.split(":").map(Number);
  const [endHour, endMinute] = prefs.quietEnd.split(":").map(Number);
  const start = startHour * 60 + startMinute;
  const end = endHour * 60 + endMinute;
  if (start === end) return false;
  if (start < end) return current >= start && current < end;
  return current >= start || current < end;
}

export function coupleDeviceGate(prefs: CoupleNotifyPrefs, kind: string, now = new Date()) {
  const category = categoryForCoupleKind(kind);
  if (category && !prefs.categories[category]) return "skipped-category" as const;
  if (!prefs.devicePush) return "skipped-pref" as const;
  if (isQuietHour(now, prefs)) return "quiet-hours" as const;
  return "send" as const;
}

type PrefRow = {
  userId: string;
  devicePush: boolean;
  categoriesJson: string;
  quietEnabled: boolean;
  quietStart: string;
  quietEnd: string;
};

function preferenceTable() {
  return (prisma as unknown as {
    coupleNotifyPreference: {
      findUnique: (args: { where: { userId: string } }) => Promise<PrefRow | null>;
      upsert: (args: {
        where: { userId: string };
        create: PrefRow & { updatedAt: Date };
        update: Omit<PrefRow, "userId"> & { updatedAt: Date };
      }) => Promise<PrefRow>;
      findMany: () => Promise<PrefRow[]>;
    };
  }).coupleNotifyPreference;
}

function fromRow(row: PrefRow | null) {
  if (!row) return defaults();
  let categories: Partial<Record<CoupleNotifyCategory, boolean>> = {};
  try {
    categories = JSON.parse(row.categoriesJson) as Partial<Record<CoupleNotifyCategory, boolean>>;
  } catch {
    categories = {};
  }
  return merge({
    devicePush: row.devicePush,
    categories,
    quietEnabled: row.quietEnabled,
    quietStart: row.quietStart,
    quietEnd: row.quietEnd,
  });
}

async function readFileMap() {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as Record<string, Stored>;
  } catch {
    return {};
  }
}

export async function getCoupleNotifyPrefs(userId: string): Promise<CoupleNotifyPrefs> {
  if (!useDatabase()) {
    const map = await readFileMap();
    return merge(map[userId]);
  }
  try {
    return fromRow(await preferenceTable().findUnique({ where: { userId } }));
  } catch (error) {
    console.error("[couples-notify] prefs", error instanceof Error ? error.message : "failed");
    return defaults();
  }
}

export async function saveCoupleNotifyPrefs(userId: string, patch: Partial<Stored>) {
  const current = await getCoupleNotifyPrefs(userId);
  const next = merge({
    devicePush: typeof patch.devicePush === "boolean" ? patch.devicePush : current.devicePush,
    categories: { ...current.categories, ...patch.categories },
    quietEnabled: typeof patch.quietEnabled === "boolean" ? patch.quietEnabled : current.quietEnabled,
    quietStart: patch.quietStart ?? current.quietStart,
    quietEnd: patch.quietEnd ?? current.quietEnd,
  });
  if (!useDatabase()) {
    const map = await readFileMap();
    map[userId] = next;
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(map));
    return next;
  }
  const row = {
    devicePush: next.devicePush,
    categoriesJson: JSON.stringify(next.categories),
    quietEnabled: next.quietEnabled,
    quietStart: next.quietStart,
    quietEnd: next.quietEnd,
    updatedAt: new Date(),
  };
  await preferenceTable().upsert({
    where: { userId },
    create: { userId, ...row },
    update: row,
  });
  return next;
}

export async function listCoupleDevotionReminderUserIds() {
  if (!useDatabase()) {
    const map = await readFileMap();
    return Object.entries(map)
      .filter(([, stored]) => merge(stored).categories.devotionReminder)
      .map(([userId]) => userId);
  }
  try {
    const rows = await preferenceTable().findMany();
    return rows.filter((row) => fromRow(row).categories.devotionReminder).map((row) => row.userId);
  } catch {
    return [];
  }
}

export async function sendCoupleSelfTest(userId: string) {
  return sendPushToUsersWithPushEnabled(
    [userId],
    {
      title: "Couples Hub test",
      body: "This test alert is only for your phone.",
      url: "/couples/marriage/notifications?opened=1",
    },
    { inboxDedupeKey: `couple-self-test:${userId}:${Date.now()}` },
  );
}

export async function getCoupleNotifyHealth(userId: string) {
  const preferences = await getCoupleNotifyPrefs(userId);
  if (!useDatabase()) {
    return {
      configured: isPushConfigured(),
      publicKey: getVapidPublicKey(),
      pushEnabled: false,
      devices: { web: 0, native: 0 },
      preferences,
      latest: null as null | {
        kind: string;
        providerStatus: string;
        attempted: boolean;
        pushEnabled: boolean;
        hasWebSubscription: boolean;
        hasNativeToken: boolean;
        createdAt: string;
      },
      lastOpenedAt: null as string | null,
    };
  }
  const [user, web, native, latest, opened] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { pushEnabled: true } }),
    prisma.pushSubscription.count({ where: { userId } }),
    prisma.nativePushToken.count({ where: { userId } }),
    prisma.coupleNotifyDiagnostic.findFirst({
      where: { recipientUserId: userId, providerStatus: { not: "opened" } },
      orderBy: { createdAt: "desc" },
      select: {
        kind: true,
        providerStatus: true,
        attempted: true,
        pushEnabled: true,
        hasWebSubscription: true,
        hasNativeToken: true,
        createdAt: true,
      },
    }),
    prisma.coupleNotifyDiagnostic.findFirst({
      where: { recipientUserId: userId, providerStatus: "opened" },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
  ]);
  return {
    configured: isPushConfigured(),
    publicKey: getVapidPublicKey(),
    pushEnabled: user?.pushEnabled !== false,
    devices: { web, native },
    preferences,
    latest: latest
      ? {
          kind: latest.kind,
          providerStatus: latest.providerStatus,
          attempted: latest.attempted,
          pushEnabled: latest.pushEnabled,
          hasWebSubscription: latest.hasWebSubscription,
          hasNativeToken: latest.hasNativeToken,
          createdAt: latest.createdAt.toISOString(),
        }
      : null,
    lastOpenedAt: opened?.createdAt.toISOString() ?? null,
  };
}
