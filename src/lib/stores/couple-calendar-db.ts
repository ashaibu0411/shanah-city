import { prisma } from "@/lib/db";
import type {
  CoupleCalendarCustomUnit,
  CoupleCalendarEventRecord,
  CoupleCalendarRecurrence,
} from "@/lib/couple-calendar-types";
import { parseCategory, parseRecurrence } from "@/lib/couple-calendar-utils";
import { parseReminderMinutes } from "@/lib/couple-calendar-recurrence";

function mapRecord(row: {
  id: string;
  coupleLinkId: string;
  createdBy: string;
  title: string;
  notes: string | null;
  category: string;
  startAt: Date;
  endAt: Date | null;
  allDay: boolean;
  timezone: string;
  recurrence: string | null;
  recurrenceEnd: Date | null;
  customInterval: number | null;
  customUnit: string | null;
  reminderMin: number | null;
  reminderMinutes: string | null;
  seriesId: string | null;
  occurrenceKey: string | null;
  cancelled: boolean;
  createdAt: Date;
  updatedAt: Date;
}): CoupleCalendarEventRecord {
  const reminderMinutes = parseReminderMinutes(row.reminderMinutes, row.reminderMin);
  return {
    id: row.id,
    coupleLinkId: row.coupleLinkId,
    createdBy: row.createdBy,
    title: row.title,
    notes: row.notes ?? undefined,
    category: parseCategory(row.category),
    startAt: row.startAt.toISOString(),
    endAt: row.endAt?.toISOString(),
    allDay: row.allDay,
    timezone: row.timezone,
    recurrence: row.recurrence ? parseRecurrence(row.recurrence) : undefined,
    recurrenceEnd: row.recurrenceEnd?.toISOString(),
    customInterval: row.customInterval ?? undefined,
    customUnit:
      row.customUnit === "week" || row.customUnit === "month" || row.customUnit === "year" || row.customUnit === "day"
        ? row.customUnit
        : undefined,
    reminderMin: row.reminderMin ?? undefined,
    reminderMinutes,
    seriesId: row.seriesId ?? undefined,
    occurrenceKey: row.occurrenceKey ?? undefined,
    cancelled: row.cancelled,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listCoupleCalendarEvents(coupleLinkId: string) {
  const rows = await prisma.coupleCalendarEvent.findMany({
    where: { coupleLinkId },
    orderBy: { startAt: "asc" },
  });
  return rows.map(mapRecord);
}

export async function getCoupleCalendarEventById(id: string) {
  const row = await prisma.coupleCalendarEvent.findUnique({ where: { id } });
  return row ? mapRecord(row) : null;
}

export async function createCoupleCalendarEvent(input: {
  coupleLinkId: string;
  createdBy: string;
  title: string;
  notes?: string;
  category: CoupleCalendarEventRecord["category"];
  startAt: string;
  endAt?: string;
  allDay: boolean;
  timezone: string;
  recurrence?: CoupleCalendarRecurrence;
  recurrenceEnd?: string;
  customInterval?: number;
  customUnit?: CoupleCalendarCustomUnit;
  reminderMin?: number;
  reminderMinutes?: number[];
  seriesId?: string;
  occurrenceKey?: string;
  cancelled?: boolean;
}) {
  const reminderMinutes = parseReminderMinutes(input.reminderMinutes, input.reminderMin);
  const row = await prisma.coupleCalendarEvent.create({
    data: {
      id: `ccal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      coupleLinkId: input.coupleLinkId,
      createdBy: input.createdBy,
      title: input.title.trim(),
      notes: input.notes?.trim() || null,
      category: input.category,
      startAt: new Date(input.startAt),
      endAt: input.endAt ? new Date(input.endAt) : null,
      allDay: input.allDay,
      timezone: input.timezone,
      recurrence: input.recurrence && input.recurrence !== "none" ? input.recurrence : null,
      recurrenceEnd: input.recurrenceEnd ? new Date(input.recurrenceEnd) : null,
      customInterval: input.customInterval ?? null,
      customUnit: input.customUnit ?? null,
      reminderMin: reminderMinutes[0] ?? input.reminderMin ?? null,
      reminderMinutes: reminderMinutes.length ? reminderMinutes.join(",") : null,
      seriesId: input.seriesId ?? null,
      occurrenceKey: input.occurrenceKey ?? null,
      cancelled: input.cancelled === true,
    },
  });
  return mapRecord(row);
}

export async function updateCoupleCalendarEvent(
  id: string,
  input: Partial<{
    title: string;
    notes: string | null;
    category: CoupleCalendarEventRecord["category"];
    startAt: string;
    endAt: string | null;
    allDay: boolean;
    timezone: string;
    recurrence: CoupleCalendarRecurrence | null;
    recurrenceEnd: string | null;
    customInterval: number | null;
    customUnit: CoupleCalendarCustomUnit | null;
    reminderMin: number | null;
    reminderMinutes: number[] | null;
    seriesId: string | null;
    occurrenceKey: string | null;
    cancelled: boolean;
  }>,
) {
  const row = await prisma.coupleCalendarEvent.update({
    where: { id },
    data: {
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.startAt !== undefined ? { startAt: new Date(input.startAt) } : {}),
      ...(input.endAt !== undefined
        ? { endAt: input.endAt ? new Date(input.endAt) : null }
        : {}),
      ...(input.allDay !== undefined ? { allDay: input.allDay } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.recurrence !== undefined
        ? {
            recurrence:
              input.recurrence && input.recurrence !== "none" ? input.recurrence : null,
          }
        : {}),
      ...(input.recurrenceEnd !== undefined
        ? { recurrenceEnd: input.recurrenceEnd ? new Date(input.recurrenceEnd) : null }
        : {}),
      ...(input.customInterval !== undefined ? { customInterval: input.customInterval } : {}),
      ...(input.customUnit !== undefined ? { customUnit: input.customUnit } : {}),
      ...(input.reminderMin !== undefined ? { reminderMin: input.reminderMin } : {}),
      ...(input.reminderMinutes !== undefined
        ? {
            reminderMinutes: input.reminderMinutes?.length ? input.reminderMinutes.join(",") : null,
            reminderMin: input.reminderMinutes?.[0] ?? null,
          }
        : {}),
      ...(input.seriesId !== undefined ? { seriesId: input.seriesId } : {}),
      ...(input.occurrenceKey !== undefined ? { occurrenceKey: input.occurrenceKey } : {}),
      ...(input.cancelled !== undefined ? { cancelled: input.cancelled } : {}),
    },
  });
  return mapRecord(row);
}

export async function deleteCoupleCalendarEvent(id: string) {
  await prisma.coupleCalendarEvent.deleteMany({ where: { OR: [{ id }, { seriesId: id }] } });
}

export async function listReminderCandidateEvents() {
  const rows = await prisma.coupleCalendarEvent.findMany({
    where: {
      cancelled: false,
      seriesId: null,
      OR: [{ reminderMin: { not: null } }, { reminderMinutes: { not: null } }],
    },
  });
  return rows.map(mapRecord);
}
