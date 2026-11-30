import { NextResponse } from "next/server";
import { retryGuestSubmissionNotifications } from "@/lib/guest-submission-notify-server";
import { listFormNotificationDeliveries } from "@/lib/form-notification-dispatch-server";

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const auth = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!secret || auth !== secret) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const guestId = new URL(request.url).searchParams.get("guestId")?.trim();
  if (!guestId || guestId.length > 120) {
    return NextResponse.json({ error: "guestId query param required." }, { status: 400 });
  }

  const forceAdmin = new URL(request.url).searchParams.get("forceAdmin") === "1";
  const forceAck = new URL(request.url).searchParams.get("forceAck") === "1";

  const result = await retryGuestSubmissionNotifications(guestId, {
    ...(forceAdmin ? { forceAdmin: true } : {}),
    ...(forceAck ? { forceAck: true } : {}),
  });

  if (!result) {
    return NextResponse.json({ error: "Guest not found or missing email." }, { status: 404 });
  }

  const deliveries = await listFormNotificationDeliveries("guest_connect", guestId);

  return NextResponse.json({
    ok: true,
    guestId,
    result,
    deliveries: deliveries.slice(0, 20),
  });
}