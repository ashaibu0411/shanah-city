import type { PublicMember } from "@/lib/auth-types";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { getActiveCoupleLinkForUserId } from "@/lib/couple-link-server";
import {
  buildStartEndIso,
  parseCategory,
  parseRecurrence,
  recordToPlannable,
  virtualAnniversaryPlannables,
} from "@/lib/couple-calendar-utils";
import type { CoupleCalendarPlannable } from "@/lib/couple-calendar-types";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { calendarPush } from "@/lib/couple-notify-payload";
import { notifyLinkedPartner } from "@/lib/couple-partner-notify";
import { addDaysToDateKey, getZonedDateParts } from "@/lib/denver-time";
import {
  occurrenceDateKeysInWindow,
  occurrenceInstant,
  parseReminderMinutes,
  recurrenceRuleFromKind,
} from "@/lib/couple-calendar-recurrence";
import type { CoupleCalendarEditScope, CoupleCalendarEventRecord } from "@/lib/couple-calendar-types";
import { useDatabase } from "@/lib/use-database";
import * as coupleCalendarDb from "@/lib/stores/couple-calendar-db";
import * as coupleCalendarJson from "@/lib/stores/couple-calendar-json";

const store = () => (useDatabase() ? coupleCalendarDb : coupleCalendarJson);

function expandCalendarFeed(records: CoupleCalendarEventRecord[]): CoupleCalendarPlannable[] {
  const overrides = records.filter((record) => record.seriesId);
  const masters = records.filter((record) => !record.seriesId && !record.cancelled);
  const today = getZonedDateParts().dateKey;
  const from = addDaysToDateKey(today, -400);
  const until = addDaysToDateKey(today, 730);
  const items: CoupleCalendarPlannable[] = [];

  for (const master of masters) {
    const timezone = master.timezone || "America/Denver";
    const startKey = getZonedDateParts(new Date(master.startAt), timezone).dateKey;
    const endKey = master.recurrenceEnd
      ? getZonedDateParts(new Date(master.recurrenceEnd), timezone).dateKey
      : null;
    const rule = recurrenceRuleFromKind(master.recurrence ?? "none", {
      interval: master.customInterval,
      unit: master.customUnit,
      endDateKey: endKey,
    });
    const keys = occurrenceDateKeysInWindow({
      startDateKey: startKey,
      rule,
      fromDateKey: from,
      untilDateKey: until,
      limit: 1300,
    });
    for (const key of keys) {
      const override = overrides.find((item) => item.seriesId === master.id && item.occurrenceKey === key);
      if (override?.cancelled) continue;
      const source = override ?? master;
      const instant =
        override?.startAt
          ? new Date(override.startAt)
          : occurrenceInstant(key, new Date(master.startAt), timezone, master.allDay);
      if (!instant || Number.isNaN(instant.getTime())) continue;
      const duration =
        master.endAt && master.startAt
          ? new Date(master.endAt).getTime() - new Date(master.startAt).getTime()
          : 0;
      items.push({
        id: override ? override.id : rule.kind === "none" ? master.id : `${master.id}@${key}`,
        masterId: master.id,
        seriesId: rule.kind === "none" ? undefined : master.id,
        occurrenceKey: key,
        title: source.title,
        category: source.category,
        allDay: source.allDay,
        notes: source.notes,
        startAt: instant.toISOString(),
        endAt: duration > 0 ? new Date(instant.getTime() + duration).toISOString() : source.endAt,
        timezone,
        recurrence: master.recurrence,
        recurrenceEnd: master.recurrenceEnd,
        customInterval: master.customInterval,
        customUnit: master.customUnit,
        reminderMin: source.reminderMin ?? master.reminderMin,
        reminderMinutes: source.reminderMinutes?.length ? source.reminderMinutes : master.reminderMinutes,
        createdBy: source.createdBy,
        startsOn: key,
        endsOn: key,
      });
    }
  }
  return items;
}

function notifyCalendarPartner(
  link: { id: string; userAId: string; userBId: string },
  userId: string,
  kind: "created" | "updated" | "cancelled",
  event: { id: string; title: string; startAt: string; timezone: string },
) {
  const partnerId = partnerIdFromLink(link, userId);
  if (!partnerId || partnerId === userId) return;
  const push = calendarPush(kind, event);
  void notifyLinkedPartner({
    partnerId,
    coupleLinkId: link.id,
    kind: kind === "created" ? "calendar-created" : kind === "updated" ? "calendar-updated" : "calendar-cancelled",
    payload: { title: push.title, body: push.body, url: push.url },
    dedupeKey: push.dedupeKey,
  }).catch((error) => {
    console.error("[couples-notify] calendar", error instanceof Error ? error.message : "failed");
  });
}

export async function getCoupleCalendarForUser(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  const records = await store().listCoupleCalendarEvents(link.id);
  const stored = expandCalendarFeed(records);

  const anniversaryDate = link.anniversaryDate?.trim();
  const virtual = anniversaryDate ? virtualAnniversaryPlannables(anniversaryDate) : [];

  const items: CoupleCalendarPlannable[] = [...stored, ...virtual];

  return {
    coupleLinkId: link.id,
    anniversaryDate: link.anniversaryDate,
    items,
    records,
  };
}

async function assertEventAccess(user: PublicMember, eventId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const event = await store().getCoupleCalendarEventById(eventId);
  if (!event || event.coupleLinkId !== link.id) {
    throw new Error("Event not found.");
  }
  return { link, event };
}

export async function createCoupleCalendarEventForUser(
  user: PublicMember,
  body: Record<string, unknown>,
) {
  const link = await assertActiveCoupleWorkspace(user);
  const title = String(body.title ?? "").trim();
  if (!title) throw new Error("Enter a title.");

  const dateKey = String(body.dateKey ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new Error("Choose a valid date.");
  }

  const allDay = body.allDay === true;
  const { startAt, endAt, timezone } = buildStartEndIso({
    dateKey,
    time: String(body.time ?? ""),
    endDateKey: String(body.endDateKey ?? "").trim() || undefined,
    endTime: String(body.endTime ?? "").trim() || undefined,
    allDay,
    timezone: String(body.timezone ?? "America/Denver"),
  });

  const reminderMinutes = parseReminderMinutes(
    body.reminderMinutes ?? body.reminderMin,
    null,
  );
  const recurrence = parseRecurrence(body.recurrence);
  const endRaw = String(body.recurrenceEnd ?? "").trim();
  const customUnit =
    body.customUnit === "week" || body.customUnit === "month" || body.customUnit === "year" ? body.customUnit : "day";
  const customInterval = Number(body.customInterval);

  const record = await store().createCoupleCalendarEvent({
    coupleLinkId: link.id,
    createdBy: user.id,
    title,
    notes: String(body.notes ?? "").trim() || undefined,
    category: parseCategory(body.category),
    startAt,
    endAt,
    allDay,
    timezone,
    recurrence,
    recurrenceEnd:
      /^\d{4}-\d{2}-\d{2}$/.test(endRaw)
        ? buildStartEndIso({ dateKey: endRaw, allDay: true, timezone }).startAt
        : undefined,
    customInterval: recurrence === "custom" && Number.isFinite(customInterval) ? customInterval : undefined,
    customUnit: recurrence === "custom" ? customUnit : undefined,
    reminderMinutes,
  });

  notifyCalendarPartner(link, user.id, "created", record);
  return recordToPlannable(record);
}

function calendarTarget(eventId: string, body: Record<string, unknown>) {
  const [id, embeddedKey] = eventId.split("@");
  const occurrenceKey = String(body.occurrenceKey ?? embeddedKey ?? "").trim();
  const scope: CoupleCalendarEditScope =
    body.editScope === "future" || body.editScope === "occurrence" || body.editScope === "series"
      ? body.editScope
      : embeddedKey
        ? "occurrence"
        : "series";
  return {
    id,
    occurrenceKey: /^\d{4}-\d{2}-\d{2}$/.test(occurrenceKey) ? occurrenceKey : "",
    scope,
  };
}

export async function updateCoupleCalendarEventForUser(
  user: PublicMember,
  eventId: string,
  body: Record<string, unknown>,
) {
  const target = calendarTarget(eventId, body);
  const { link, event } = await assertEventAccess(user, target.id);
  const master = event.seriesId ? (await store().getCoupleCalendarEventById(event.seriesId)) ?? event : event;
  const recurring = Boolean(master.recurrence && master.recurrence !== "none");
  const scope = recurring ? target.scope : "series";

  const title = body.title !== undefined ? String(body.title).trim() : undefined;
  if (title !== undefined && !title) throw new Error("Enter a title.");

  const patch: Parameters<typeof coupleCalendarDb.updateCoupleCalendarEvent>[1] = {};

  if (title !== undefined) patch.title = title;
  if (body.notes !== undefined) {
    patch.notes = String(body.notes).trim() || null;
  }
  if (body.category !== undefined) patch.category = parseCategory(body.category);
  if (body.allDay !== undefined) patch.allDay = body.allDay === true;
  if (body.recurrence !== undefined) patch.recurrence = parseRecurrence(body.recurrence);
  if (body.reminderMin !== undefined || body.reminderMinutes !== undefined) {
    patch.reminderMinutes = parseReminderMinutes(body.reminderMinutes ?? body.reminderMin, null);
  }
  if (body.recurrenceEnd !== undefined) {
    const endRaw = String(body.recurrenceEnd ?? "").trim();
    patch.recurrenceEnd = /^\d{4}-\d{2}-\d{2}$/.test(endRaw)
      ? buildStartEndIso({ dateKey: endRaw, allDay: true, timezone: master.timezone }).startAt
      : null;
  }
  if (body.customInterval !== undefined) {
    const interval = Number(body.customInterval);
    patch.customInterval = Number.isFinite(interval) ? Math.min(30, Math.max(1, Math.floor(interval))) : null;
  }
  if (body.customUnit === "day" || body.customUnit === "week" || body.customUnit === "month" || body.customUnit === "year") {
    patch.customUnit = body.customUnit;
  }

  if (body.dateKey !== undefined) {
    const dateKey = String(body.dateKey).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      throw new Error("Choose a valid date.");
    }
    const allDay = body.allDay === true || patch.allDay === true;
    const { startAt, endAt, timezone } = buildStartEndIso({
      dateKey,
      time: String(body.time ?? ""),
      endDateKey: String(body.endDateKey ?? "").trim() || undefined,
      endTime: String(body.endTime ?? "").trim() || undefined,
      allDay,
      timezone: String(body.timezone ?? "America/Denver"),
    });
    patch.startAt = startAt;
    patch.endAt = endAt ?? null;
    patch.timezone = timezone;
    patch.allDay = allDay;
  }

  if (scope === "occurrence" && target.occurrenceKey) {
    const records = await store().listCoupleCalendarEvents(link.id);
    const existing = records.find(
      (item) => item.seriesId === master.id && item.occurrenceKey === target.occurrenceKey,
    );
    const saved = existing
      ? await store().updateCoupleCalendarEvent(existing.id, patch)
      : await store().createCoupleCalendarEvent({
          coupleLinkId: link.id,
          createdBy: user.id,
          title: patch.title ?? master.title,
          notes: patch.notes === null ? undefined : patch.notes ?? master.notes,
          category: patch.category ?? master.category,
          startAt: patch.startAt ?? master.startAt,
          endAt: patch.endAt || master.endAt,
          allDay: patch.allDay ?? master.allDay,
          timezone: patch.timezone ?? master.timezone,
          recurrence: "none",
          reminderMinutes: patch.reminderMinutes ?? master.reminderMinutes ?? undefined,
          seriesId: master.id,
          occurrenceKey: target.occurrenceKey,
        });
    notifyCalendarPartner(link, user.id, "updated", saved);
    return recordToPlannable(saved);
  }

  if (scope === "future" && target.occurrenceKey) {
    const endKey = addDaysToDateKey(target.occurrenceKey, -1);
    await store().updateCoupleCalendarEvent(master.id, {
      recurrenceEnd: buildStartEndIso({ dateKey: endKey, allDay: true, timezone: master.timezone }).startAt,
    });
    const created = await store().createCoupleCalendarEvent({
      coupleLinkId: link.id,
      createdBy: user.id,
      title: patch.title ?? master.title,
      notes: patch.notes === null ? undefined : patch.notes ?? master.notes,
      category: patch.category ?? master.category,
      startAt: patch.startAt ?? master.startAt,
      endAt: patch.endAt || master.endAt,
      allDay: patch.allDay ?? master.allDay,
      timezone: patch.timezone ?? master.timezone,
      recurrence: patch.recurrence === undefined ? master.recurrence : patch.recurrence ?? "none",
      recurrenceEnd: patch.recurrenceEnd || undefined,
      customInterval: patch.customInterval ?? master.customInterval ?? undefined,
      customUnit: patch.customUnit ?? master.customUnit ?? undefined,
      reminderMinutes: patch.reminderMinutes ?? master.reminderMinutes ?? undefined,
    });
    notifyCalendarPartner(link, user.id, "updated", created);
    return recordToPlannable(created);
  }

  const updated = await store().updateCoupleCalendarEvent(master.id, patch);
  notifyCalendarPartner(link, user.id, "updated", updated);
  return recordToPlannable(updated);
}

export async function deleteCoupleCalendarEventForUser(user: PublicMember, eventId: string, body: Record<string, unknown> = {}) {
  const target = calendarTarget(eventId, body);
  const { link, event } = await assertEventAccess(user, target.id);
  const master = event.seriesId ? (await store().getCoupleCalendarEventById(event.seriesId)) ?? event : event;
  const recurring = Boolean(master.recurrence && master.recurrence !== "none");
  const scope = recurring ? target.scope : "series";

  if (scope === "occurrence" && target.occurrenceKey) {
    const records = await store().listCoupleCalendarEvents(link.id);
    const existing = records.find(
      (item) => item.seriesId === master.id && item.occurrenceKey === target.occurrenceKey,
    );
    if (existing) {
      await store().updateCoupleCalendarEvent(existing.id, { cancelled: true });
    } else {
      await store().createCoupleCalendarEvent({
        coupleLinkId: link.id,
        createdBy: user.id,
        title: master.title,
        category: master.category,
        startAt: master.startAt,
        allDay: master.allDay,
        timezone: master.timezone,
        recurrence: "none",
        seriesId: master.id,
        occurrenceKey: target.occurrenceKey,
        cancelled: true,
      });
    }
    notifyCalendarPartner(link, user.id, "cancelled", master);
    return;
  }

  if (scope === "future" && target.occurrenceKey) {
    const endKey = addDaysToDateKey(target.occurrenceKey, -1);
    await store().updateCoupleCalendarEvent(master.id, {
      recurrenceEnd: buildStartEndIso({ dateKey: endKey, allDay: true, timezone: master.timezone }).startAt,
    });
    notifyCalendarPartner(link, user.id, "cancelled", master);
    return;
  }

  await store().deleteCoupleCalendarEvent(master.id);
  notifyCalendarPartner(link, user.id, "cancelled", master);
}

export async function getCoupleLinkAnniversaryForUser(userId: string) {
  const link = await getActiveCoupleLinkForUserId(userId);
  return link?.anniversaryDate;
}
