import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { presentMember, rankMemberMatches } from "@/lib/finance-team/member-search";
import { getZonedDateParts, addDaysToDateKey } from "@/lib/denver-time";
import {
  attendanceRange,
  attendanceWindowState,
  denverInstant,
  eventAttendanceDateKey,
  formatClock,
  mergeAttendanceServices,
  parseClock,
  previousEquivalentDateKey,
  selectAttendanceWindow,
  type AttendanceEventInput,
  type AttendanceServiceSetting,
  type AttendanceSessionInput,
  type OpenAttendanceWindow,
} from "@/lib/attendance-windows";
import {
  AttendanceAuthError,
  ATTENDANCE_MANAGE_PERMISSION,
  ATTENDANCE_MINISTRY_PERMISSION,
  canManageAttendance,
  type AttendanceActor,
} from "@/lib/attendance-access-server";
import { serviceAttendanceRecordId, serviceAttendanceReasonLabel } from "@/lib/service-attendance";

export class AttendanceInputError extends Error {}

const memberSelect = { id: true, name: true, displayName: true, email: true, phone: true, avatarUrl: true } as const;

function id(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function noteCalendarAttendanceChange(actor: { id: string; name: string }, summary: string) {
  await prisma.attendanceAuditEvent.create({
    data: { id: id("aaudit"), actorId: actor.id, actorName: actor.name, action: "event_attendance", summary },
  }).catch(() => undefined);
}

async function audit(actor: AttendanceActor, action: string, summary: string) {
  await prisma.attendanceAuditEvent.create({
    data: { id: id("aaudit"), actorId: actor.user.id, actorName: actor.user.name, action, summary },
  });
}

function assertManage(actor: AttendanceActor) {
  if (!canManageAttendance(actor)) throw new AttendanceAuthError();
}

async function ministryUserIds(actor: AttendanceActor) {
  if (actor.level !== "ministry") return null;
  const groups = await prisma.group.findMany({ select: { adminIds: true, memberIds: true } });
  const ids = new Set<string>();
  for (const group of groups) {
    const admins = Array.isArray(group.adminIds) ? group.adminIds.filter((value): value is string => typeof value === "string") : [];
    if (!admins.includes(actor.user.id)) continue;
    const members = Array.isArray(group.memberIds) ? group.memberIds.filter((value): value is string => typeof value === "string") : [];
    members.forEach((memberId) => ids.add(memberId));
  }
  return ids;
}

async function loadControls() {
  const [settings, sessions, events] = await Promise.all([
    prisma.attendanceServiceSetting.findMany(),
    prisma.attendanceSession.findMany({
      where: { closesAt: { gte: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) } },
      orderBy: { opensAt: "asc" },
    }),
    prisma.churchEvent.findMany({
      where: { attendanceEnabled: true },
      select: { id: true, title: true, startsOn: true, date: true, attendanceOpenTime: true, attendanceCloseTime: true, attendanceEnabled: true },
    }),
  ]);
  const eventWindows: AttendanceEventInput[] = events.flatMap((event) => {
    const dateKey = eventAttendanceDateKey(event);
    const openMinutes = parseClock(event.attendanceOpenTime ?? "");
    const closeMinutes = parseClock(event.attendanceCloseTime ?? "");
    if (!dateKey || openMinutes == null || closeMinutes == null || closeMinutes < openMinutes) return [];
    return [{ id: event.id, title: event.title, dateKey, openMinutes, closeMinutes, enabled: event.attendanceEnabled }];
  });
  return {
    services: settings as AttendanceServiceSetting[],
    sessions: sessions as AttendanceSessionInput[],
    events: eventWindows,
  };
}

export async function listOpenAttendanceWindows(now = new Date()): Promise<OpenAttendanceWindow[]> {
  const controls = await loadControls();
  return attendanceWindowState({ now, ...controls }).open;
}

export async function attendanceDashboard(actor: AttendanceActor) {
  if (actor.level === "none") throw new AttendanceAuthError();
  const now = new Date();
  const controls = await loadControls();
  const state = attendanceWindowState({ now, ...controls });
  const scope = await ministryUserIds(actor);
  const dateKey = state.dateKey;
  const previousKey = previousEquivalentDateKey(dateKey);
  const serviceKeys = state.open.map((window) => window.key);
  const whereToday = {
    serviceDateKey: dateKey,
    ...(serviceKeys.length === 1 ? { serviceKey: serviceKeys[0] } : {}),
    ...(scope ? { userId: { in: [...scope] } } : {}),
  };
  const [todayRows, previousCount, visitors, diagnostics, recent] = await Promise.all([
    prisma.serviceAttendance.findMany({ where: whereToday, orderBy: { checkedInAt: "desc" } }),
    prisma.serviceAttendance.count({
      where: {
        serviceDateKey: previousKey,
        ...(serviceKeys.length === 1 ? { serviceKey: serviceKeys[0] } : {}),
        ...(scope ? { userId: { in: [...scope] } } : {}),
      },
    }),
    prisma.guestSubmission.count({ where: { isFirstVisit: true, visitDate: dateKey } }),
    prisma.serviceAttendanceDiagnostic.findMany({
      where: { serviceDateKey: dateKey, ...(scope ? { userId: { in: [...scope] } } : {}) },
      orderBy: { updatedAt: "desc" },
      take: 40,
    }),
    prisma.serviceAttendance.findMany({
      where: scope ? { userId: { in: [...scope] } } : {},
      orderBy: { checkedInAt: "desc" },
      take: 12,
    }),
  ]);
  const ids = [...new Set([...todayRows, ...recent, ...diagnostics].map((row) => row.userId).filter((value): value is string => Boolean(value)))];
  const people = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: memberSelect }) : [];
  const byId = new Map(people.map((person) => [person.id, presentMember(person)]));
  const weekStart = addDaysToDateKey(dateKey, -7 * 8);
  const trendRows = await prisma.serviceAttendance.findMany({
    where: { serviceDateKey: { gte: weekStart, lte: dateKey }, ...(scope ? { userId: { in: [...scope] } } : {}) },
    select: { serviceDateKey: true, userId: true },
  });
  const weekly = weekBuckets(dateKey, trendRows);
  const monthly = monthBuckets(dateKey, trendRows);
  const services = mergeAttendanceServices(controls.services);
  const groupRows = await prisma.group.findMany({ select: { id: true, name: true, adminIds: true }, orderBy: { name: "asc" } });
  const groups = groupRows.flatMap((group) => {
    const admins = Array.isArray(group.adminIds) ? group.adminIds.filter((value): value is string => typeof value === "string") : [];
    if (actor.level === "ministry" && !admins.includes(actor.user.id)) return [];
    return [{ id: group.id, name: group.name }];
  });
  const audits = actor.level === "ministry"
    ? []
    : await prisma.attendanceAuditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 12 });
  return {
    level: actor.level,
    canManage: canManageAttendance(actor),
    canGrant: actor.isSeniorPastor,
    dateKey,
    status: state.status,
    open: state.open,
    scheduled: state.scheduled.map((session) => ({
      id: session.id,
      label: session.label,
      serviceKey: session.serviceKey,
      dateKey: session.dateKey,
      opensAt: session.opensAt.toISOString(),
      closesAt: session.closesAt.toISOString(),
    })),
    laterToday: state.laterToday.map((service) => ({ key: service.key, label: service.label, opens: formatClock(service.startMinutes) })),
    services: services.map((service) => ({ ...service, opens: formatClock(service.startMinutes), closes: formatClock(service.endMinutes) })),
    checkedIn: todayRows.length,
    previousCheckedIn: previousCount,
    firstTimeVisitors: visitors,
    recent: recent.map((row) => presentCheckIn(row, byId)),
    difficulties: diagnostics
      .filter((row) => row.reason !== "recorded")
      .map((row) => ({
        id: row.id,
        name: row.userId ? byId.get(row.userId)?.name || "Member" : "Member",
        reason: row.reason,
        label: serviceAttendanceReasonLabel(row.reason),
        updatedAt: row.updatedAt.toISOString(),
      })),
    weekly,
    monthly,
    audits: audits.map((row) => ({ id: row.id, actorName: row.actorName, summary: row.summary, createdAt: row.createdAt.toISOString() })),
    groups,
  };
}

function presentCheckIn(
  row: { id: string; userId: string; serviceKey: string; serviceDateKey: string; checkedInAt: Date; source: string; manualReason: string | null; recordedByUserId: string | null },
  byId: Map<string, ReturnType<typeof presentMember>>,
) {
  const person = byId.get(row.userId);
  return {
    id: row.id,
    userId: row.userId,
    name: person?.name || "Member",
    avatarUrl: person?.avatarUrl ?? null,
    serviceKey: row.serviceKey,
    serviceDateKey: row.serviceDateKey,
    checkedInAt: row.checkedInAt.toISOString(),
    source: row.source === "manual" ? "manual" : "geofence",
    manualReason: row.manualReason,
  };
}

function weekBuckets(anchor: string, rows: { serviceDateKey: string }[]) {
  const parts = getZonedDateParts(denverInstant(anchor, 12 * 60));
  const thisStart = addDaysToDateKey(parts.dateKey, -parts.weekday);
  return Array.from({ length: 8 }, (_, index) => {
    const start = addDaysToDateKey(thisStart, (index - 7) * 7);
    const end = addDaysToDateKey(start, 6);
    const count = rows.filter((row) => row.serviceDateKey >= start && row.serviceDateKey <= end).length;
    return { start, end, count };
  });
}

function monthBuckets(anchor: string, rows: { serviceDateKey: string }[]) {
  const year = Number(anchor.slice(0, 4));
  const month = Number(anchor.slice(5, 7));
  return Array.from({ length: 6 }, (_, index) => {
    const cursor = new Date(Date.UTC(year, month - 1 - (5 - index), 1));
    const key = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, "0")}`;
    return { month: key, count: rows.filter((row) => row.serviceDateKey.startsWith(key)).length };
  });
}

export async function saveAttendanceService(
  actor: AttendanceActor,
  input: { key: string; label: string; weekday: number; start: string; end: string; enabled: boolean },
) {
  assertManage(actor);
  const startMinutes = parseClock(input.start);
  const endMinutes = parseClock(input.end);
  if (startMinutes == null || endMinutes == null || endMinutes < startMinutes) {
    throw new AttendanceInputError("Enter an opening and closing time.");
  }
  if (!Number.isInteger(input.weekday) || input.weekday < 0 || input.weekday > 6) {
    throw new AttendanceInputError("Choose the day of the week.");
  }
  const saved = await prisma.attendanceServiceSetting.upsert({
    where: { key: input.key },
    create: {
      key: input.key,
      label: input.label.trim() || input.key,
      weekday: input.weekday,
      startMinutes,
      endMinutes,
      enabled: input.enabled,
      updatedBy: actor.user.id,
    },
    update: {
      label: input.label.trim() || input.key,
      weekday: input.weekday,
      startMinutes,
      endMinutes,
      enabled: input.enabled,
      updatedBy: actor.user.id,
    },
  });
  await audit(actor, input.enabled ? "enable_service" : "disable_service", `${saved.enabled ? "Enabled" : "Disabled"} ${saved.label}. ${formatClock(saved.startMinutes)} to ${formatClock(saved.endMinutes)}.`);
  return saved;
}

export async function openAttendanceNow(actor: AttendanceActor, serviceKey: string, minutes = 180) {
  assertManage(actor);
  const services = mergeAttendanceServices(await prisma.attendanceServiceSetting.findMany());
  const service = services.find((row) => row.key === serviceKey);
  if (!service) throw new AttendanceInputError("Choose a service.");
  const now = new Date();
  const parts = getZonedDateParts(now);
  const closeMinutes = Math.min(23 * 60 + 59, parts.hour * 60 + parts.minute + Math.min(Math.max(minutes, 15), 360));
  const session = await prisma.attendanceSession.create({
    data: {
      id: id("asess"),
      serviceKey,
      label: service.label,
      dateKey: parts.dateKey,
      opensAt: now,
      closesAt: denverInstant(parts.dateKey, closeMinutes),
      status: "open",
      source: "open_now",
      createdBy: actor.user.id,
      updatedAt: now,
    },
  });
  await audit(actor, "open_window", `Opened ${service.label} until ${formatClock(closeMinutes)}.`);
  return session;
}

export async function closeAttendanceNow(actor: AttendanceActor, serviceKey: string) {
  assertManage(actor);
  const now = new Date();
  const parts = getZonedDateParts(now);
  const services = mergeAttendanceServices(await prisma.attendanceServiceSetting.findMany());
  const service = services.find((row) => row.key === serviceKey);
  const session = await prisma.attendanceSession.create({
    data: {
      id: id("asess"),
      serviceKey,
      label: service?.label || serviceKey,
      dateKey: parts.dateKey,
      opensAt: now,
      closesAt: denverInstant(parts.dateKey, 23 * 60 + 59),
      status: "closed",
      source: "close_now",
      createdBy: actor.user.id,
      updatedAt: now,
    },
  });
  await audit(actor, "close_window", `Closed ${session.label} for the rest of today.`);
  return session;
}

export async function extendAttendance(actor: AttendanceActor, serviceKey: string, extraMinutes: number) {
  assertManage(actor);
  const minutes = Math.min(Math.max(Math.round(extraMinutes), 15), 180);
  const now = new Date();
  const open = await listOpenAttendanceWindows(now);
  const current = open.find((window) => window.key === serviceKey);
  if (!current) throw new AttendanceInputError("That check-in window is not open.");
  const parts = getZonedDateParts(now);
  const closeMinutes = Math.min(23 * 60 + 59, parts.hour * 60 + parts.minute + minutes);
  const session = await prisma.attendanceSession.create({
    data: {
      id: id("asess"),
      serviceKey,
      label: current.label,
      dateKey: parts.dateKey,
      opensAt: now,
      closesAt: denverInstant(parts.dateKey, closeMinutes),
      status: "open",
      source: "extend",
      createdBy: actor.user.id,
      updatedAt: now,
    },
  });
  await audit(actor, "extend_window", `Extended ${current.label} until ${formatClock(closeMinutes)}.`);
  return session;
}

export async function scheduleAttendance(
  actor: AttendanceActor,
  input: { serviceKey: string; label: string; dateKey: string; open: string; close: string },
) {
  assertManage(actor);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateKey)) throw new AttendanceInputError("Choose a date.");
  const openMinutes = parseClock(input.open);
  const closeMinutes = parseClock(input.close);
  if (openMinutes == null || closeMinutes == null || closeMinutes <= openMinutes) {
    throw new AttendanceInputError("The closing time must be after the opening time.");
  }
  const session = await prisma.attendanceSession.create({
    data: {
      id: id("asess"),
      serviceKey: input.serviceKey || "scheduled",
      label: input.label.trim() || "Scheduled service",
      dateKey: input.dateKey,
      opensAt: denverInstant(input.dateKey, openMinutes),
      closesAt: denverInstant(input.dateKey, closeMinutes),
      status: "scheduled",
      source: "schedule",
      createdBy: actor.user.id,
      updatedAt: new Date(),
    },
  });
  await audit(actor, "schedule_window", `Scheduled ${session.label} on ${input.dateKey} from ${formatClock(openMinutes)} to ${formatClock(closeMinutes)}.`);
  return session;
}

export async function searchAttendanceMembers(actor: AttendanceActor, query: string) {
  assertManage(actor);
  const q = query.trim().slice(0, 80);
  if (q.length < 1) return { members: [] };
  const digits = q.replace(/\D/g, "");
  const named = await prisma.user.findMany({
    where: {
      OR: [
        { name: { startsWith: q, mode: "insensitive" } },
        { displayName: { startsWith: q, mode: "insensitive" } },
        { email: { startsWith: q, mode: "insensitive" } },
        { name: { contains: ` ${q}`, mode: "insensitive" } },
        { displayName: { contains: ` ${q}`, mode: "insensitive" } },
        ...(q.length >= 3 ? [{ email: { contains: q, mode: "insensitive" as const } }] : []),
      ],
    },
    select: memberSelect,
    take: 40,
  });
  const phoneIds = digits.length
    ? await prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM "User"
        WHERE phone IS NOT NULL
          AND regexp_replace(phone, '[^0-9]', '', 'g') LIKE ${`${digits}%`}
        LIMIT 20
      `
    : [];
  const missing = phoneIds.map((row) => row.id).filter((memberId) => !named.some((row) => row.id === memberId));
  const extra = missing.length ? await prisma.user.findMany({ where: { id: { in: missing } }, select: memberSelect }) : [];
  return { members: rankMemberMatches(q, [...named, ...extra]).slice(0, 8).map(presentMember) };
}

export async function manualCheckIn(
  actor: AttendanceActor,
  input: { userId: string; serviceKey: string; reason: string },
) {
  assertManage(actor);
  const reason = input.reason.trim().slice(0, 240);
  if (reason.length < 3) throw new AttendanceInputError("Record why this check-in is being entered manually.");
  const member = await prisma.user.findUnique({ where: { id: input.userId }, select: { id: true, name: true, displayName: true, participationType: true } });
  if (!member) throw new AttendanceInputError("Choose a member from the directory.");
  const open = await listOpenAttendanceWindows();
  const window = selectAttendanceWindow(open, input.serviceKey);
  if (!window) {
    throw new AttendanceInputError(open.length > 1 ? "Choose which service this check-in belongs to." : "Check-in is not open for that service.");
  }
  const recordId = serviceAttendanceRecordId(member.id, window.dateKey, window.key);
  const existing = await prisma.serviceAttendance.findUnique({ where: { id: recordId } });
  if (existing) throw new AttendanceInputError("This member is already checked in for that service.");
  try {
    const created = await prisma.serviceAttendance.create({
      data: {
        id: recordId,
        userId: member.id,
        serviceKey: window.key,
        serviceDateKey: window.dateKey,
        checkedInAt: new Date(),
        distanceMeters: 0,
        source: "manual",
        recordedByUserId: actor.user.id,
        manualReason: reason,
      },
    });
    await audit(actor, "manual_check_in", `Manually checked in ${member.displayName || member.name} for ${window.label}. ${reason}`);
    return { id: created.id, checkedInAt: created.checkedInAt.toISOString(), service: window };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AttendanceInputError("This member is already checked in for that service.");
    }
    throw error;
  }
}

export async function attendanceReport(actor: AttendanceActor, input: {
  period: string;
  anchor: string;
  start?: string;
  end?: string;
  serviceKey?: string;
  groupId?: string;
  userId?: string;
  quietDays?: number;
}) {
  if (actor.level === "none") throw new AttendanceAuthError();
  const range = attendanceRange(input.period, input.anchor, { start: input.start, end: input.end });
  const scope = await ministryUserIds(actor);
  let groupIds: string[] | null = null;
  if (input.groupId) {
    const group = await prisma.group.findUnique({ where: { id: input.groupId }, select: { memberIds: true, adminIds: true } });
    const members = Array.isArray(group?.memberIds) ? group.memberIds.filter((value): value is string => typeof value === "string") : [];
    const admins = Array.isArray(group?.adminIds) ? group.adminIds.filter((value): value is string => typeof value === "string") : [];
    if (actor.level === "ministry" && !admins.includes(actor.user.id)) throw new AttendanceAuthError();
    groupIds = members;
  }
  const allowed = scope && groupIds ? groupIds.filter((memberId) => scope.has(memberId)) : groupIds ?? (scope ? [...scope] : null);
  if (input.userId && allowed && !allowed.includes(input.userId)) throw new AttendanceAuthError();
  const rows = await prisma.serviceAttendance.findMany({
    where: {
      serviceDateKey: { gte: range.start, lte: range.end },
      ...(input.serviceKey ? { serviceKey: input.serviceKey } : {}),
      ...(input.userId ? { userId: input.userId } : allowed ? { userId: { in: allowed } } : {}),
    },
    orderBy: { checkedInAt: "desc" },
    take: 2000,
  });
  const counts = new Map<string, number>();
  rows.forEach((row) => counts.set(row.userId, (counts.get(row.userId) ?? 0) + 1));
  const unique = counts.size;
  const regularIds = [...counts.entries()].filter(([, count]) => count >= 3).map(([userId]) => userId);
  const quietDays = Math.min(Math.max(input.quietDays ?? 30, 7), 365);
  const quietSince = addDaysToDateKey(range.end, -quietDays);
  const recentIds = new Set(
    (await prisma.serviceAttendance.findMany({
      where: { serviceDateKey: { gte: quietSince }, ...(allowed ? { userId: { in: allowed } } : {}) },
      select: { userId: true },
      distinct: ["userId"],
    })).map((row) => row.userId),
  );
  const quietIds = allowed
    ? allowed.filter((userId) => !recentIds.has(userId)).slice(0, 80)
    : (await prisma.user.findMany({
        where: {
          ...(recentIds.size ? { id: { notIn: [...recentIds] } } : {}),
          participationType: "member",
        },
        select: { id: true },
        orderBy: { name: "asc" },
        take: 80,
      })).map((person) => person.id);
  const people = await prisma.user.findMany({
    where: { id: { in: [...new Set([...counts.keys(), ...quietIds])] } },
    select: { id: true, name: true, displayName: true },
  });
  const names = new Map(people.map((person) => [person.id, person.displayName || person.name]));
  return {
    range,
    recorded: rows.length,
    unique,
    regular: regularIds.map((userId) => ({ userId, name: names.get(userId) || "Member", count: counts.get(userId) ?? 0 })),
    noRecentCheckIn: quietIds.map((userId) => ({ userId, name: names.get(userId) || "Member" })),
    quietDays,
    note: "These figures are recorded check-ins. A missing check-in is not a record of absence.",
    rows: rows.slice(0, 200).map((row) => ({
      id: row.id,
      name: names.get(row.userId) || "Member",
      serviceKey: row.serviceKey,
      serviceDateKey: row.serviceDateKey,
      checkedInAt: row.checkedInAt.toISOString(),
      source: row.source === "manual" ? "manual" : "geofence",
    })),
  };
}

export function attendanceCsv(report: Awaited<ReturnType<typeof attendanceReport>>) {
  const lines = ["Name,Service,Date,Checked in,Source"];
  for (const row of report.rows) {
    lines.push([row.name, row.serviceKey, row.serviceDateKey, row.checkedInAt, row.source].map(csvCell).join(","));
  }
  return lines.join("\n");
}

function csvCell(value: string) {
  return `"${value.replaceAll("\"", "\"\"")}"`;
}

export async function memberAttendanceHistory(actor: AttendanceActor | null, userId: string, self: boolean) {
  if (!self) {
    if (!actor || actor.level === "none") throw new AttendanceAuthError();
    const scope = await ministryUserIds(actor);
    if (scope && !scope.has(userId)) throw new AttendanceAuthError();
  }
  const year = getZonedDateParts().dateKey.slice(0, 4);
  const rows = await prisma.serviceAttendance.findMany({
    where: { userId },
    orderBy: { checkedInAt: "desc" },
    take: 200,
  });
  const yearRows = rows.filter((row) => row.serviceDateKey.startsWith(year));
  const months = monthBuckets(getZonedDateParts().dateKey, yearRows);
  return {
    last: rows[0] ? { serviceKey: rows[0].serviceKey, serviceDateKey: rows[0].serviceDateKey, checkedInAt: rows[0].checkedInAt.toISOString(), source: rows[0].source } : null,
    yearCount: yearRows.length,
    recent: rows.slice(0, 12).map((row) => ({
      id: row.id,
      serviceKey: row.serviceKey,
      serviceDateKey: row.serviceDateKey,
      checkedInAt: row.checkedInAt.toISOString(),
      source: row.source === "manual" ? "manual" : "geofence",
    })),
    months,
    note: "This is recorded check-in history, not a complete record of who was in the room.",
  };
}

export async function setAttendanceAccess(actor: AttendanceActor, userId: string, level: "manage" | "ministry" | "none") {
  if (!actor.isSeniorPastor) throw new AttendanceAuthError();
  const member = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
  if (!member) throw new AttendanceInputError("Choose a member from the directory.");
  await prisma.delegatedPermission.deleteMany({
    where: { userId: member.id, permission: { in: [ATTENDANCE_MANAGE_PERMISSION, ATTENDANCE_MINISTRY_PERMISSION] } },
  });
  if (level !== "none") {
    const permission = level === "manage" ? ATTENDANCE_MANAGE_PERMISSION : ATTENDANCE_MINISTRY_PERMISSION;
    await prisma.delegatedPermission.create({
      data: { userId: member.id, permission, grantedBy: actor.user.id, active: true },
    });
  }
  await audit(actor, "attendance_access", `${level === "none" ? "Removed" : "Granted"} attendance ${level} for ${member.name}.`);
}

export async function listAttendanceAccess(actor: AttendanceActor) {
  if (!actor.isSeniorPastor) throw new AttendanceAuthError();
  const grants = await prisma.delegatedPermission.findMany({
    where: { permission: { in: [ATTENDANCE_MANAGE_PERMISSION, ATTENDANCE_MINISTRY_PERMISSION] }, active: true },
  });
  const users = grants.length
    ? await prisma.user.findMany({ where: { id: { in: grants.map((grant) => grant.userId) } }, select: memberSelect })
    : [];
  const byId = new Map(users.map((user) => [user.id, presentMember(user)]));
  return grants.flatMap((grant) => {
    const person = byId.get(grant.userId);
    if (!person) return [];
    return [{ userId: grant.userId, name: person.name, avatarUrl: person.avatarUrl, level: grant.permission === ATTENDANCE_MANAGE_PERMISSION ? "manage" : "ministry" }];
  });
}
