import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { AttendanceAuthError, canReadAttendanceReports, getAttendanceActor } from "@/lib/attendance-access-server";
import {
  AttendanceInputError,
  attendanceCsv,
  attendanceDashboard,
  attendanceReport,
  closeAttendanceNow,
  extendAttendance,
  listAttendanceAccess,
  manualCheckIn,
  memberAttendanceHistory,
  openAttendanceNow,
  saveAttendanceService,
  scheduleAttendance,
  searchAttendanceMembers,
  setAttendanceAccess,
} from "@/lib/attendance-admin-server";
import { getZonedDateParts } from "@/lib/denver-time";

export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

async function actorFromRequest() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) return { error: json({ error: "Sign in required." }, 401) };
  const actor = await getAttendanceActor(user);
  if (!actor || !canReadAttendanceReports(actor)) return { error: json({ error: "Attendance permission required." }, 403) };
  return { actor };
}

function denied(error: unknown) {
  if (error instanceof AttendanceAuthError) return json({ error: error.message }, 403);
  if (error instanceof AttendanceInputError) return json({ error: error.message }, 400);
  console.error("[attendance-admin]", error instanceof Error ? error.name : "error");
  return json({ error: "Attendance request failed." }, 500);
}

export async function GET(request: Request) {
  const auth = await actorFromRequest();
  if (auth.error) return auth.error;
  const url = new URL(request.url);
  const view = url.searchParams.get("view") ?? "dashboard";
  const anchor = url.searchParams.get("anchor") || getZonedDateParts().dateKey;
  try {
    if (view === "dashboard") return json(await attendanceDashboard(auth.actor));
    if (view === "members") return json(await searchAttendanceMembers(auth.actor, url.searchParams.get("q") ?? ""));
    if (view === "history") return json(await memberAttendanceHistory(auth.actor, url.searchParams.get("userId") ?? "", false));
    if (view === "access") return json({ grants: await listAttendanceAccess(auth.actor) });
    if (view === "report" || view === "export") {
      const report = await attendanceReport(auth.actor, {
        period: url.searchParams.get("period") ?? "week",
        anchor,
        start: url.searchParams.get("start") ?? undefined,
        end: url.searchParams.get("end") ?? undefined,
        serviceKey: url.searchParams.get("service") ?? undefined,
        groupId: url.searchParams.get("groupId") ?? undefined,
        userId: url.searchParams.get("userId") ?? undefined,
        quietDays: Number(url.searchParams.get("quietDays") ?? 30),
      });
      if (view === "export") {
        return new NextResponse(attendanceCsv(report), {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": "attachment; filename=\"attendance.csv\"",
            "Cache-Control": "private, no-store",
          },
        });
      }
      return json(report);
    }
    return json({ error: "Unknown attendance view." }, 404);
  } catch (error) {
    return denied(error);
  }
}

export async function POST(request: Request) {
  const auth = await actorFromRequest();
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "Invalid request." }, 400);
  const action = String(body.action ?? "");
  try {
    if (action === "open") return json({ session: await openAttendanceNow(auth.actor, String(body.serviceKey ?? "")) });
    if (action === "close") return json({ session: await closeAttendanceNow(auth.actor, String(body.serviceKey ?? "")) });
    if (action === "extend") return json({ session: await extendAttendance(auth.actor, String(body.serviceKey ?? ""), Number(body.minutes ?? 30)) });
    if (action === "schedule") {
      return json({
        session: await scheduleAttendance(auth.actor, {
          serviceKey: String(body.serviceKey ?? "scheduled"),
          label: String(body.label ?? ""),
          dateKey: String(body.dateKey ?? ""),
          open: String(body.open ?? ""),
          close: String(body.close ?? ""),
        }),
      });
    }
    if (action === "save-service") {
      return json({
        service: await saveAttendanceService(auth.actor, {
          key: String(body.key ?? ""),
          label: String(body.label ?? ""),
          weekday: Number(body.weekday),
          start: String(body.start ?? ""),
          end: String(body.end ?? ""),
          enabled: body.enabled !== false,
        }),
      });
    }
    if (action === "manual-check-in") {
      return json(await manualCheckIn(auth.actor, {
        userId: String(body.userId ?? ""),
        serviceKey: String(body.serviceKey ?? ""),
        reason: String(body.reason ?? ""),
      }));
    }
    if (action === "set-access") {
      const level = body.level === "manage" || body.level === "ministry" ? body.level : "none";
      await setAttendanceAccess(auth.actor, String(body.userId ?? ""), level);
      return json({ ok: true });
    }
    return json({ error: "Unknown attendance action." }, 404);
  } catch (error) {
    return denied(error);
  }
}
