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
  const window = serviceAttendanceWindow();
  const user = await sessionUser();
  if (!window) {
    return NextResponse.json(
      { windowOpen: false, eligible: false, reason: "window_closed", attendance: null },
      { headers: noStore },
    );
  }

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
        attendance: null,
      },
      { status: user ? 200 : 401, headers: noStore },
    );
  }

  try {
    const existing = await findServiceAttendance(user.id);
    return NextResponse.json(
      {
        windowOpen: true,
        eligible: true,
        reason: existing ? "already_checked_in" : "ready",
        service: window,
        attendance: existing
          ? { checkedInAt: existing.checkedInAt.toISOString() }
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

  const window = serviceAttendanceWindow();
  const eligibility = serviceAttendanceEligibility(user);
  if (!window) {
    return NextResponse.json({ ok: false, outcome: "window_closed" }, { status: 409, headers: noStore });
  }
  if (eligibility !== "eligible") {
    await rememberServiceAttendanceDiagnostic({
      userId: user.id,
      serviceDateKey: window.dateKey,
      serviceKey: window.key,
      reason: "not_member",
    });
    return NextResponse.json({ ok: false, outcome: "not_member" }, { status: 403, headers: noStore });
  }

  let body: { lat?: unknown; lng?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const result = await recordServiceAttendance({
    userId: user.id,
    lat: Number(body.lat),
    lng: Number(body.lng),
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
