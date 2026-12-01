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
  morning_guide: "7:00 AM · daily fasting guide",
  prayer_6pm: "5:55 PM · 6:00 PM prayer",
  prayer_8pm: "7:55 PM · 8:00 PM prayer",
  prayer_midnight: "11:55 PM · midnight closing prayer (12:00 AM MST)",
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