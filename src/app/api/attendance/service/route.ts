import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  enforceRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit-server";
import {
  findServiceAttendance,
  recordServiceAttendance,
  rememberServiceAttendanceDiagnostic,
} from "@/lib/service-attendance-server";
import { listOpenAttendanceWindows } from "@/lib/attendance-admin-server";
import { selectAttendanceWindow } from "@/lib/attendance-windows";
import {
  serviceAttendanceEligibility,
  serviceAttendanceWindow,
} from "@/lib/service-attendance";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

async function sessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return getUserFromSession(token);
}

export async function GET() {
  const open = await listOpenAttendanceWindows().catch(() => {
    const fallback = serviceAttendanceWindow();
    return fallback ? [{ ...fallback, source: "recurring" as const, eventId: null }] : [];
  });
  const user = await sessionUser();
  if (!open.length) {
    return NextResponse.json(
      { windowOpen: false, eligible: false, reason: "window_closed", attendance: null },
      { headers: noStore },
    );
  }
  const window = open[0];

  const eligibility = serviceAttendanceEligibility(user);
  if (!user || eligibility !== "eligible") {
    if (user && eligibility === "not_member") {
      await rememberServiceAttendanceDiagnostic({
        userId: user.id,
        serviceDateKey: window.dateKey,
        serviceKey: window.key,
        reason: "not_member",
      });
    }
    return NextResponse.json(
      {
        windowOpen: true,
        eligible: false,
        reason: eligibility,
        service: window,
        services: open,
        choiceRequired: open.length > 1,
        attendance: null,
      },
      { status: user ? 200 : 401, headers: noStore },
    );
  }

  try {
    const matches = await Promise.all(open.map((item) => findServiceAttendance(user.id, new Date(), item)));
    const existing = matches.find((row) => row);
    return NextResponse.json(
      {
        windowOpen: true,
        eligible: true,
        reason: existing ? "already_checked_in" : "ready",
        service: existing ? open.find((item) => item.key === existing.serviceKey) ?? window : window,
        services: open,
        choiceRequired: open.length > 1 && !existing,
        attendance: existing
          ? { checkedInAt: existing.checkedInAt.toISOString(), serviceKey: existing.serviceKey }
          : null,
      },
      { headers: noStore },
    );
  } catch {
    await rememberServiceAttendanceDiagnostic({
      userId: user.id,
      serviceDateKey: window.dateKey,
      serviceKey: window.key,
      reason: "temporary_error",
    });
    return NextResponse.json(
      { windowOpen: true, eligible: true, reason: "temporary_error", service: window, attendance: null },
      { status: 503, headers: noStore },
    );
  }
}

export async function POST(request: Request) {
  const user = await sessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, outcome: "signed_out" }, { status: 401, headers: noStore });
  }

  const ip = getClientIp(request);
  const rateLimited = await enforceRateLimit(`attendance:service:${user.id}:${ip}`, {
    limit: 12,
    windowSeconds: 15 * 60,
  });
  if (!rateLimited.allowed) {
    return rateLimitResponse(rateLimited.retryAfterSeconds);
  }

  const open = await listOpenAttendanceWindows().catch(() => {
    const fallback = serviceAttendanceWindow();
    return fallback ? [{ ...fallback, source: "recurring" as const, eventId: null }] : [];
  });
  const eligibility = serviceAttendanceEligibility(user);
  if (!open.length) {
    return NextResponse.json({ ok: false, outcome: "window_closed" }, { status: 409, headers: noStore });
  }
  if (eligibility !== "eligible") {
    await rememberServiceAttendanceDiagnostic({
      userId: user.id,
      serviceDateKey: open[0].dateKey,
      serviceKey: open[0].key,
      reason: "not_member",
    });
    return NextResponse.json({ ok: false, outcome: "not_member" }, { status: 403, headers: noStore });
  }

  let body: { lat?: unknown; lng?: unknown; serviceKey?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const window = selectAttendanceWindow(open, typeof body.serviceKey === "string" ? body.serviceKey : null);
  if (!window) {
    return NextResponse.json(
      { ok: false, outcome: open.length > 1 ? "choose_service" : "window_closed", services: open },
      { status: 409, headers: noStore },
    );
  }

  const result = await recordServiceAttendance({
    userId: user.id,
    lat: Number(body.lat),
    lng: Number(body.lng),
    window,
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, outcome: result.status },
      { status: result.statusCode, headers: noStore },
    );
  }

  return NextResponse.json(
    { ok: true, outcome: result.status, checkedInAt: result.checkedInAt },
    { status: result.status === "recorded" ? 201 : 200, headers: noStore },
  );
}
