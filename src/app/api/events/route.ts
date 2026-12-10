import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  canManageChurchEvents,
  canManageGroupEvents,
} from "@/lib/group-permissions-server";
import { getGroups } from "@/lib/group-server";
import { isGroupMember } from "@/lib/group-admin-utils";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { isGroupSyncedCalendarEventId } from "@/lib/choir-calendar-utils";
import { notifyChoirManualCalendarEvent } from "@/lib/choir-notify-server";
import { getConfiguredWorshipGroupId } from "@/lib/worship-access-server";
import {
  createEvent,
  deleteEvent,
  getEvents,
  updateEvent,
} from "@/lib/event-server";
import { resolveRsvpGroupName } from "@/lib/event-rsvp-access-server";
import { parseEventRsvpFields } from "@/lib/event-rsvp-utils";
import { sendEventRsvpNotification } from "@/lib/event-rsvp-server";
import type { ChurchEvent } from "@/lib/types";
import { applyEventEdit } from "@/lib/event-presentation";
import { noteCalendarAttendanceChange } from "@/lib/attendance-admin-server";
import { recordContentAudit } from "@/lib/content-audit";

function attendanceFieldsFromBody(body: Record<string, unknown>) {
  const touched =
    body.attendanceEnabled !== undefined ||
    body.attendanceOpenTime !== undefined ||
    body.attendanceCloseTime !== undefined;
  if (!touched) return { fields: {} as Partial<ChurchEvent> };
  const enabled = body.attendanceEnabled === true;
  if (!enabled) {
    return {
      fields: {
        attendanceEnabled: false,
        attendanceOpenTime: null,
        attendanceCloseTime: null,
      } satisfies Partial<ChurchEvent>,
    };
  }
  const open = String(body.attendanceOpenTime ?? "").trim();
  const close = String(body.attendanceCloseTime ?? "").trim();
  if (!/^\d{2}:\d{2}$/.test(open) || !/^\d{2}:\d{2}$/.test(close) || close <= open) {
    return { error: "Attendance check-in needs an opening time before the closing time.", fields: {} as Partial<ChurchEvent> };
  }
  return {
    fields: {
      attendanceEnabled: true,
      attendanceOpenTime: open,
      attendanceCloseTime: close,
    } satisfies Partial<ChurchEvent>,
  };
}

function parseEventBody(body: Record<string, unknown>) {
  const groupId = body.groupId ? String(body.groupId).trim() : undefined;
  const groupName = body.groupName ? String(body.groupName).trim() : undefined;
  const recurringWeekdayRaw = body.recurringWeekday;
  const recurringMonthDayRaw = body.recurringMonthDay;

  return {
    title: String(body.title ?? "").trim(),
    date: String(body.date ?? "").trim(),
    time: String(body.time ?? "").trim(),
    location: String(body.location ?? "").trim(),
    campusId: body.campusId ? String(body.campusId) : undefined,
    groupId: groupId || undefined,
    groupName: groupName || undefined,
    startsOn: body.startsOn ? String(body.startsOn).trim() : undefined,
    endsOn: body.endsOn ? String(body.endsOn).trim() : undefined,
    recurringWeekday:
      recurringWeekdayRaw === "" || recurringWeekdayRaw == null
        ? undefined
        : Number(recurringWeekdayRaw),
    recurringMonthDay:
      recurringMonthDayRaw === "" || recurringMonthDayRaw == null
        ? undefined
        : Number(recurringMonthDayRaw),
    published: body.published === false ? false : true,
  };
}

async function normalizeRsvpFields(
  body: Record<string, unknown>,
  eventGroupId?: string | null,
) {
  const rsvp = parseEventRsvpFields(body);
  if (!rsvp.rsvpEnabled) {
    return {
      rsvpEnabled: false,
      rsvpAudience: null,
      rsvpGroupId: null,
      rsvpGroupName: null,
      rsvpDeadline: null,
      rsvpCapacity: null,
      rsvpInstructions: null,
      rsvpCouplesMode: false,
    };
  }

  const audience = rsvp.rsvpAudience ?? (eventGroupId ? "group" : "church");
  const rsvpGroupId =
    audience === "group" ? rsvp.rsvpGroupId ?? eventGroupId ?? null : null;
  const rsvpGroupName =
    audience === "group" && rsvpGroupId
      ? rsvp.rsvpGroupName ?? (await resolveRsvpGroupName(rsvpGroupId))
      : null;

  return {
    rsvpEnabled: true,
    rsvpAudience: audience,
    rsvpGroupId,
    rsvpGroupName,
    rsvpDeadline: rsvp.rsvpDeadline ?? null,
    rsvpCapacity: rsvp.rsvpCapacity ?? null,
    rsvpInstructions: rsvp.rsvpInstructions ?? null,
    rsvpCouplesMode: rsvp.rsvpCouplesMode ?? false,
  };
}

async function assertCanManageEvent(
  user: Awaited<ReturnType<typeof getUserFromSession>>,
  groupId?: string | null,
) {
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  if (groupId) {
    if (!(await canManageGroupEvents(user, groupId))) {
      return NextResponse.json(
        { error: "Group admin or Admin Group access required." },
        { status: 403 },
      );
    }
    return null;
  }

  if (!(await canManageChurchEvents(user))) {
    return NextResponse.json({ error: "Admin Group access required." }, { status: 403 });
  }

  return null;
}

function shouldNotifyRsvpAudience(body: Record<string, unknown>) {
  return body.notifyAudience !== false;
}

async function maybeNotifyRsvpAudience(
  event: ChurchEvent,
  previous: ChurchEvent | undefined,
  user: NonNullable<Awaited<ReturnType<typeof getUserFromSession>>>,
  body: Record<string, unknown>,
) {
  if (!shouldNotifyRsvpAudience(body) || !event.rsvpEnabled) {
    return null;
  }

  const newlyEnabled = !previous?.rsvpEnabled && event.rsvpEnabled;
  const explicitNotify = body.notifyAudience === true;
  if (!newlyEnabled && !explicitNotify) {
    return null;
  }

  try {
    return await sendEventRsvpNotification(event, user.id, {
      isReminder: Boolean(previous?.rsvpEnabled && explicitNotify),
    });
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const includeUnpublished = searchParams.get("all") === "1";
  const groupParam = searchParams.get("groupId");
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const isAdmin = await canManageAsAdmin(user);

  if (includeUnpublished) {
    if (!isAdmin) {
      return NextResponse.json({ error: "Admin Group access required." }, { status: 403 });
    }
    const events = await getEvents({ includeUnpublished: true });
    return NextResponse.json({ events, canManage: true });
  }

  if (groupParam && groupParam !== "church") {
    if (!user) {
      return NextResponse.json({ error: "Sign in to view group events." }, { status: 401 });
    }

    if (!isAdmin) {
      const groups = await getGroups();
      const group = groups.find((entry) => entry.id === groupParam);
      if (!group || !isGroupMember(group, user.id)) {
        return NextResponse.json({ error: "Group membership required." }, { status: 403 });
      }
    }

    const events = await getEvents({ groupId: groupParam });
    const canManage = await canManageGroupEvents(user, groupParam);
    return NextResponse.json({ events, canManage });
  }

  const canManage = await canManageChurchEvents(user);
  const events = await getEvents({ groupId: null, includeUnpublished: canManage });
  return NextResponse.json({ events, canManage });
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const body = await request.json();
  const input = parseEventBody(body);

  if (!input.title || !input.date || !input.time || !input.location) {
    return NextResponse.json(
      { error: "Title, date, time, and location are required." },
      { status: 400 },
    );
  }

  const denied = await assertCanManageEvent(user, input.groupId ?? null);
  if (denied) return denied;

  if (input.groupId) {
    const groups = await getGroups();
    const group = groups.find((entry) => entry.id === input.groupId);
    if (!group) {
      return NextResponse.json({ error: "Group not found." }, { status: 404 });
    }
    input.groupName = group.name;
  }

  if (input.recurringMonthDay != null) {
    const start = input.startsOn;
    if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
        !Number.isInteger(input.recurringMonthDay) ||
        input.recurringMonthDay < 1 || input.recurringMonthDay > 31 ||
        Number(start.slice(8, 10)) !== input.recurringMonthDay ||
        input.recurringWeekday != null ||
        (input.endsOn && input.endsOn < start)) {
      return NextResponse.json({ error: "Monthly repeat needs a valid start date and matching day of month. End date must not precede start." }, { status: 400 });
    }
  }
  const attendance = attendanceFieldsFromBody(body);
  if (attendance.error) {
    return NextResponse.json({ error: attendance.error }, { status: 400 });
  }
  const rsvpFields = await normalizeRsvpFields(body, input.groupId ?? null);
  let presentationPatch: Partial<ChurchEvent> = {};
  try {
    presentationPatch = applyEventEdit(
      { ...input, id: "new", published: input.published, presentation: {} },
      body,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the event.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
  const event = await createEvent({
    ...input,
    ...rsvpFields,
    ...attendance.fields,
    ...presentationPatch,
    published: presentationPatch.published ?? input.published,
  });
  await recordContentAudit({
    kind: "event",
    targetId: event.id,
    action: event.published === false ? "draft" : "create",
    actorId: user!.id,
    detail: event.title,
  });
  if (attendance.fields.attendanceEnabled) {
    await noteCalendarAttendanceChange(
      { id: user!.id, name: user!.name },
      `Enabled attendance for ${event.title} from ${event.attendanceOpenTime} to ${event.attendanceCloseTime}.`,
    );
  }
  const notifyResult = await maybeNotifyRsvpAudience(event, undefined, user!, body);

  if (
    event.groupId === getConfiguredWorshipGroupId() &&
    !isGroupSyncedCalendarEventId(event.id)
  ) {
    await notifyChoirManualCalendarEvent({
      event,
      actor: { id: user!.id, name: user!.name },
      isUpdate: false,
    }).catch(() => undefined);
  }

  return NextResponse.json({ event, notify: notifyResult }, { status: 201 });
}

export async function PATCH(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const body = await request.json();
  const id = String(body.id ?? "");

  if (!id) {
    return NextResponse.json({ error: "Event id is required." }, { status: 400 });
  }

  const existingEvents = await getEvents({ includeUnpublished: true });
  const existing = existingEvents.find((event) => event.id === id);
  if (!existing) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const denied = await assertCanManageEvent(user, existing.groupId ?? null);
  if (denied) return denied;

  const rsvpFields =
    body.rsvpEnabled !== undefined || body.rsvpAudience !== undefined
      ? await normalizeRsvpFields(body, existing.groupId ?? null)
      : {};
  const attendance = attendanceFieldsFromBody(body);
  if (attendance.error) {
    return NextResponse.json({ error: attendance.error }, { status: 400 });
  }

  let presentationPatch: Partial<ChurchEvent> = {};
  try {
    presentationPatch = applyEventEdit(existing, body);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the event.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const event = await updateEvent(id, {
    title: presentationPatch.title ?? (body.title ? String(body.title).trim() : undefined),
    date: presentationPatch.date ?? (body.date ? String(body.date).trim() : undefined),
    time: presentationPatch.time ?? (body.time ? String(body.time).trim() : undefined),
    location: presentationPatch.location ?? (body.location ? String(body.location).trim() : undefined),
    campusId: body.campusId ? String(body.campusId) : undefined,
    groupId: body.groupId === null ? null : body.groupId ? String(body.groupId) : undefined,
    groupName:
      body.groupName === null ? null : body.groupName ? String(body.groupName) : undefined,
    startsOn: body.startsOn === null ? null : body.startsOn ? String(body.startsOn) : undefined,
    endsOn: body.endsOn === null ? null : body.endsOn ? String(body.endsOn) : undefined,
    recurringWeekday:
      body.recurringWeekday === null
        ? null
        : body.recurringWeekday != null
          ? Number(body.recurringWeekday)
          : undefined,
    recurringMonthDay:
      body.recurringMonthDay === null ? null : body.recurringMonthDay != null ? Number(body.recurringMonthDay) : undefined,
    published:
      presentationPatch.published !== undefined
        ? presentationPatch.published
        : body.published === false
          ? false
          : body.published === true
            ? true
            : undefined,
    featured: presentationPatch.featured,
    archived: presentationPatch.archived,
    presentation: presentationPatch.presentation,
    artworkWideUrl: body.artworkWideUrl === null ? "" : body.artworkWideUrl ? String(body.artworkWideUrl) : undefined,
    artworkBannerUrl: body.artworkBannerUrl === null ? "" : body.artworkBannerUrl ? String(body.artworkBannerUrl) : undefined,
    artworkSquareUrl: body.artworkSquareUrl === null ? "" : body.artworkSquareUrl ? String(body.artworkSquareUrl) : undefined,
    ...rsvpFields,
    ...attendance.fields,
  });

  if (!event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }
  if (attendance.fields.attendanceEnabled !== undefined) {
    await noteCalendarAttendanceChange(
      { id: user!.id, name: user!.name },
      attendance.fields.attendanceEnabled
        ? `Enabled attendance for ${event.title} from ${event.attendanceOpenTime} to ${event.attendanceCloseTime}.`
        : `Turned off attendance for ${event.title}.`,
    );
  }

  await recordContentAudit({
    kind: "event",
    targetId: event.id,
    action: body.resetField
      ? "reset-outlook"
      : event.archived
        ? "archive"
        : event.published === false
          ? "unpublish"
          : "update",
    actorId: user!.id,
    detail: event.title,
  });
  revalidatePath("/calendar");
  revalidatePath("/");
  revalidatePath("/church-site");
  revalidatePath("/church-site/events");
  const notifyResult = await maybeNotifyRsvpAudience(event, existing, user!, body);

  if (
    event.groupId === getConfiguredWorshipGroupId() &&
    !isGroupSyncedCalendarEventId(event.id)
  ) {
    await notifyChoirManualCalendarEvent({
      event,
      actor: { id: user!.id, name: user!.name },
      isUpdate: true,
    }).catch(() => undefined);
  }

  return NextResponse.json({ event, notify: notifyResult });
}

export async function DELETE(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const body = await request.json();
  const id = String(body.id ?? "");

  const existingEvents = await getEvents({ includeUnpublished: true });
  const existing = existingEvents.find((event) => event.id === id);
  if (!existing) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const denied = await assertCanManageEvent(user, existing.groupId ?? null);
  if (denied) return denied;

  if (isGroupSyncedCalendarEventId(id)) {
    return NextResponse.json(
      {
        error:
          "This event is synced from worship schedule or approved time away. Update or unpublish the source instead.",
      },
      { status: 400 },
    );
  }

  if (id.startsWith("outlook-")) {
    return NextResponse.json(
      { error: "Outlook events stay linked to Outlook. Archive the event instead of deleting it." },
      { status: 400 },
    );
  }

  const removed = await deleteEvent(id);
  if (!removed) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  await recordContentAudit({
    kind: "event",
    targetId: id,
    action: "delete",
    actorId: user!.id,
    detail: existing.title,
  });
  revalidatePath("/calendar");
  revalidatePath("/");
  return NextResponse.json({ ok: true });
}
