import { prisma } from "@/lib/db";
import {
  isCancelledFastingPrayerKind,
  type FastingGuideNotifyKind,
} from "@/lib/fasting-guide-2026";
import { useDatabase } from "@/lib/use-database";

const DEFAULT_SLOTS: FastingGuideNotifyKind[] = [
  "morning_guide",
  "prayer_morning",
  "prayer_6pm",
  "prayer_8pm",
  "prayer_midnight",
];

const memory = new Map<FastingGuideNotifyKind, boolean>(
  DEFAULT_SLOTS.map((kind) => [kind, !isCancelledFastingPrayerKind(kind)]),
);

export type FastingGuideReminderConfig = {
  slots: Record<FastingGuideNotifyKind, boolean>;
  globalPaused: boolean;
};

export async function ensureFastingGuideReminderSlots() {
  if (!useDatabase()) return;
  for (const kind of DEFAULT_SLOTS) {
    await prisma.fastingGuideReminderSlot.upsert({
      where: { kind },
      update: {},
      create: { kind, enabled: !isCancelledFastingPrayerKind(kind) },
    });
  }
}

export async function getFastingGuideReminderConfig(): Promise<FastingGuideReminderConfig> {
  if (!useDatabase()) {
    return {
      globalPaused: false,
      slots: Object.fromEntries(
        DEFAULT_SLOTS.map((k) => [k, isCancelledFastingPrayerKind(k) ? false : (memory.get(k) ?? true)]),
      ) as Record<
        FastingGuideNotifyKind,
        boolean
      >,
    };
  }

  await ensureFastingGuideReminderSlots();
  const rows = await prisma.fastingGuideReminderSlot.findMany();
  const slots = Object.fromEntries(
    DEFAULT_SLOTS.map((kind) => [
      kind,
      isCancelledFastingPrayerKind(kind)
        ? false
        : (rows.find((row) => row.kind === kind)?.enabled ?? true),
    ]),
  ) as Record<FastingGuideNotifyKind, boolean>;

  const globalPaused = rows.every((row) => !row.enabled);
  return { globalPaused, slots };
}

export async function isFastingGuideReminderEnabled(kind: FastingGuideNotifyKind) {
  const config = await getFastingGuideReminderConfig();
  return config.slots[kind] ?? true;
}

export async function setFastingGuideReminderSlots(
  updates: Partial<Record<FastingGuideNotifyKind, boolean>>,
  updatedBy?: string,
) {
  if (!useDatabase()) {
    for (const [kind, enabled] of Object.entries(updates)) {
      if (typeof enabled === "boolean" && !isCancelledFastingPrayerKind(kind as FastingGuideNotifyKind)) {
        memory.set(kind as FastingGuideNotifyKind, enabled);
      }
    }
    return getFastingGuideReminderConfig();
  }

  await ensureFastingGuideReminderSlots();
  for (const kind of DEFAULT_SLOTS) {
    if (typeof updates[kind] !== "boolean" || isCancelledFastingPrayerKind(kind)) continue;
    await prisma.fastingGuideReminderSlot.update({
      where: { kind },
      data: { enabled: updates[kind]!, updatedBy: updatedBy ?? null },
    });
  }
  return getFastingGuideReminderConfig();
}