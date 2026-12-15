import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import {
  listArchivedPrayerFastingPrograms,
  listActiveOrUpcomingPrayerFastingPrograms,
  listHomePrayerFastingPromos,
  listPrayerFastingProgramViews,
  mutatePrayerFastingProgram,
} from "@/lib/prayer-fasting-program-server";
import type { PrayerFastingProgramAction } from "@/lib/prayer-fasting-programs";

export async function GET(request: Request) {
  const view = new URL(request.url).searchParams.get("view") ?? "all";
  if (view === "home") {
    return NextResponse.json({ programs: await listHomePrayerFastingPromos() });
  }
  if (view === "archived") {
    return NextResponse.json({ programs: await listArchivedPrayerFastingPrograms() });
  }
  if (view === "active") {
    return NextResponse.json({ programs: await listActiveOrUpcomingPrayerFastingPrograms() });
  }
  return NextResponse.json({ programs: await listPrayerFastingProgramViews() });
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user || !(await canManageAsAdmin(user))) {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }
  const body = (await request.json()) as {
    programId?: string;
    action?: PrayerFastingProgramAction["type"];
    endDate?: string;
  };
  const programId = String(body.programId ?? "");
  try {
    let action: PrayerFastingProgramAction;
    if (body.action === "archive") action = { type: "archive" };
    else if (body.action === "restore") action = { type: "restore" };
    else if (body.action === "clear-extension") action = { type: "clear-extension" };
    else if (body.action === "extend") action = { type: "extend", endDate: String(body.endDate ?? "") };
    else return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    const program = await mutatePrayerFastingProgram(programId, action, user);
    return NextResponse.json({ program });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update program." },
      { status: 400 },
    );
  }
}
