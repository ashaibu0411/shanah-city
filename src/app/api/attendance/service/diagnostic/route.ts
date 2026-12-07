import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { enforceRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit-server";
import { rememberServiceAttendanceDiagnostic } from "@/lib/service-attendance-server";
import {
  isClientAttendanceDiagnosticReason,
  serviceAttendanceEligibility,
  serviceAttendanceWindow,
} from "@/lib/service-attendance";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const user = await getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!user) {
    return NextResponse.json({ ok: false, outcome: "signed_out" }, { status: 401 });
  }

  const rateLimited = await enforceRateLimit(`attendance:diagnostic:${user.id}:${getClientIp(request)}`, {
    limit: 20,
    windowSeconds: 15 * 60,
  });
  if (!rateLimited.allowed) return rateLimitResponse(rateLimited.retryAfterSeconds);

  const window = serviceAttendanceWindow();
  if (!window) {
    return NextResponse.json({ ok: false, outcome: "window_closed" }, { status: 409 });
  }
  if (serviceAttendanceEligibility(user) !== "eligible") {
    return NextResponse.json({ ok: false, outcome: "not_member" }, { status: 403 });
  }

  let reason = "";
  try {
    const body = await request.json();
    reason = String(body.reason ?? "");
  } catch {
    reason = "";
  }
  if (!isClientAttendanceDiagnosticReason(reason)) {
    return NextResponse.json({ ok: false, outcome: "ignored" }, { status: 400 });
  }

  await rememberServiceAttendanceDiagnostic({
    userId: user.id,
    serviceDateKey: window.dateKey,
    serviceKey: window.key,
    reason,
  });
  return NextResponse.json({ ok: true });
}
