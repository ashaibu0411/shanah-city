import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron-auth";
import { sendDueBirthdayProfileFollowUps } from "@/lib/birthday-profile-campaign-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = authorizeCronRequest(request);
  if (denied) return denied;
  try {
    const result = await sendDueBirthdayProfileFollowUps();
    return NextResponse.json({ ...result, notifications: result.sent });
  } catch {
    return NextResponse.json({ sent: 0, failed: 0, cancelled: 0, waiting: true, notifications: 0, reason: "campaign_store_unavailable" });
  }
}
