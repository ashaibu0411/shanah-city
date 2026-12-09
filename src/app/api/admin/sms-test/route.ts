import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { prisma } from "@/lib/db";
import { inspectSmsConsent, pastorSmsTestEnabled, sendPastorTestSms } from "@/lib/sms-server";
import { smsSegmentCount } from "@/lib/sms-policy";
import { prepareShanahSms, type ShanahSmsKind } from "@/lib/sms-notification-preparation-server";
import { enforceRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit-server";

const kinds: ShanahSmsKind[] = [
  "announcement",
  "service_reminder",
  "event_reminder",
  "ministry_update",
  "visitor_followup",
  "kids_checkin",
  "kids_checkout",
  "kids_contact",
];

async function pastor() {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user || !(await isSeniorPastorUser(user.id))) return null;
  return user;
}

export async function GET() {
  const user = await pastor();
  if (!user) return NextResponse.json({ error: "Senior Pastor access required." }, { status: 403 });
  const messages = await prisma.smsDelivery.findMany({
    orderBy: { queuedAt: "desc" },
    take: 20,
    select: {
      id: true,
      messageSid: true,
      phone: true,
      purpose: true,
      bodyPreview: true,
      status: true,
      errorCode: true,
      queuedAt: true,
      sentAt: true,
      deliveredAt: true,
      failedAt: true,
    },
  });
  return NextResponse.json({
    messages,
    sendingEnabled: pastorSmsTestEnabled(),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await pastor();
  if (!user) return NextResponse.json({ error: "Senior Pastor access required." }, { status: 403 });
  const limit = await enforceRateLimit(`sms:pastor-test:${user.id}:${getClientIp(request)}`, { limit: 20, windowSeconds: 15 * 60 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);
  const body = await request.json().catch(() => null);
  if (!body || !kinds.includes(body.kind)) return NextResponse.json({ error: "Choose a message purpose." }, { status: 400 });
  if (body.consentConfirmed !== true) {
    return NextResponse.json({ error: "Confirm that this recipient has SMS consent for this purpose." }, { status: 400 });
  }
  try {
    const draft = await prepareShanahSms({
      kind: body.kind,
      phone: String(body.phone ?? ""),
      title: String(body.title ?? ""),
      detail: String(body.detail ?? ""),
    });
    const consent = await inspectSmsConsent(draft.phone);
    const segments = smsSegmentCount(draft.body);
    if (body.action === "send") {
      if (!pastorSmsTestEnabled()) {
        return NextResponse.json({
          sent: false,
          error: "Test sending is not authorized. Automatic SMS remains disabled.",
        }, { status: 403 });
      }
      const idempotencyKey = String(body.idempotencyKey ?? "");
      const result = await sendPastorTestSms({
        phone: draft.phone,
        purpose: draft.kind,
        body: draft.body,
        idempotencyKey,
        confirmResend: body.confirmResend === true,
      });
      return NextResponse.json({
        ...draft,
        consent,
        segments: segments.segments,
        encoding: segments.encoding,
        ...result,
        sendingEnabled: true,
      }, { status: result.sent ? 200 : result.status === "blocked" ? 403 : 400, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({
      ...draft,
      consent,
      segments: segments.segments,
      encoding: segments.encoding,
      sendingEnabled: pastorSmsTestEnabled(),
      notice: "Preview only. No text message was sent.",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to prepare the test." }, { status: 400 });
  }
}
