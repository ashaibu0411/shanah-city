import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron-auth";
import { retryGuestSubmissionNotifications } from "@/lib/guest-submission-notify-server";
import { listFormNotificationDeliveries } from "@/lib/form-notification-dispatch-server";
import {
  enforceRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit-server";

export async function GET() {
  return NextResponse.json({ error: "Method not allowed." }, { status: 405 });
}

export async function POST(request: Request) {
  const authError = authorizeCronRequest(request);
  if (authError) return authError;

  const ip = getClientIp(request);
  const guestIdParam = new URL(request.url).searchParams.get("guestId")?.trim() ?? "";
  const rateLimit = await enforceRateLimit(
    `cron:guest-connect-retry:${ip}:${guestIdParam || "none"}`,
    { limit: 12, windowSeconds: 60 * 60 },
  );
  if (!rateLimit.allowed) {
    return rateLimitResponse(rateLimit.retryAfterSeconds);
  }

  const guestId = guestIdParam;
  if (!guestId || guestId.length > 120 || !/^guest-[a-z0-9-]+$/i.test(guestId)) {
    return NextResponse.json({ error: "Valid guestId query param required." }, { status: 400 });
  }

  const forceAdmin = new URL(request.url).searchParams.get("forceAdmin") === "1";
  const forceAck = new URL(request.url).searchParams.get("forceAck") === "1";

  console.info(
    "[cron:guest-connect-retry]",
    JSON.stringify({
      guestId,
      forceAdmin,
      forceAck,
      ip,
      at: new Date().toISOString(),
    }),
  );

  const result = await retryGuestSubmissionNotifications(guestId, {
    ...(forceAdmin ? { forceAdmin: true } : {}),
    ...(forceAck ? { forceAck: true } : {}),
  });

  if (!result) {
    return NextResponse.json({ error: "Guest not found or missing email." }, { status: 404 });
  }

  const deliveries = await listFormNotificationDeliveries("guest_connect", guestId);
  const deliverySummary = deliveries.reduce<
    Record<string, { sent: number; failed: number; pending: number; other: number }>
  >((acc, row) => {
    const bucket = acc[row.channel] ?? { sent: 0, failed: 0, pending: 0, other: 0 };
    if (row.status === "sent") bucket.sent += 1;
    else if (row.status === "failed" || row.status === "send_failed") bucket.failed += 1;
    else if (row.status === "pending") bucket.pending += 1;
    else bucket.other += 1;
    acc[row.channel] = bucket;
    return acc;
  }, {});

  return NextResponse.json({
    ok: true,
    guestId,
    result,
    deliverySummary,
  });
}