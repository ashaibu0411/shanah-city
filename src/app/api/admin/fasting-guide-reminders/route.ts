import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import type { FastingGuideNotifyKind } from "@/lib/fasting-guide-2026";
import {
  getFastingGuideReminderConfig,
  setFastingGuideReminderSlots,
} from "@/lib/fasting-guide-reminder-config-server";

const SLOT_LABELS: Record<FastingGuideNotifyKind, string> = {
  morning_guide: "5:30 PM · daily fasting guide",
  prayer_morning: "7:55 AM · Morning Prayer",
  prayer_6pm: "5:55 PM · Evening Prayer",
  prayer_8pm: "7:55 PM · Evening Prayer",
  prayer_midnight: "11:55 PM · Midnight Prayer",
};

export async function GET() {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user || !(await canManageAsAdmin(user))) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }
  const config = await getFastingGuideReminderConfig();
  return NextResponse.json({ config, labels: SLOT_LABELS });
}

export async function PATCH(request: Request) {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user || !(await canManageAsAdmin(user))) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }
  const body = await request.json();
  const slots = body.slots;
  if (!slots || typeof slots !== "object") {
    return NextResponse.json({ error: "slots object required." }, { status: 400 });
  }
  const config = await setFastingGuideReminderSlots(slots, user.id);
  return NextResponse.json({ config, labels: SLOT_LABELS });
}