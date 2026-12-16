import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { SHANAH_WORSHIP_GROUP_ID, choirPlanKey } from "@/lib/choir-group-constants";
import {
  remindPendingPreparationMembers,
  previewPreparationReminderCopy,
} from "@/lib/choir-preparation-notify-server";
import { buildChoirTeamReadinessOverview } from "@/lib/choir-team-readiness-server";
import { saveChoirPreparationReminderSettings } from "@/lib/stores/choir-preparation-reminders-db";
import { listWorshipPlans } from "@/lib/worship-server";
import { assertCanViewTeamReadiness } from "@/lib/choir-team-readiness-server";

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const url = new URL(request.url);
  const groupId = url.searchParams.get("groupId")?.trim() ?? SHANAH_WORSHIP_GROUP_ID;
  const planKey = url.searchParams.get("planKey")?.trim() || null;

  try {
    const overview = await buildChoirTeamReadinessOverview(user, groupId, planKey);
    if (!overview) {
      return NextResponse.json({ error: "Access denied or no published plans." }, { status: 403 });
    }
    return NextResponse.json({ overview });
  } catch (error) {
    console.error("[choir-team-readiness]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load team readiness." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (!(await assertCanViewTeamReadiness(user))) {
    return NextResponse.json({ error: "Leaders only." }, { status: 403 });
  }

  const body = await request.json();
  const action = String(body.action ?? "");
  const groupId = String(body.groupId ?? SHANAH_WORSHIP_GROUP_ID).trim();
  if (groupId !== SHANAH_WORSHIP_GROUP_ID) {
    return NextResponse.json({ error: "Invalid group." }, { status: 400 });
  }

  if (action === "save_settings") {
    const hours = Array.isArray(body.hoursBeforeRehearsal)
      ? body.hoursBeforeRehearsal.map(Number).filter((n: number) => Number.isFinite(n) && n > 0)
      : [48, 24, 3];
    await saveChoirPreparationReminderSettings(groupId, {
      enabled: Boolean(body.enabled),
      onPublish: Boolean(body.onPublish),
      hoursBeforeRehearsal: hours.length > 0 ? hours : [48, 24, 3],
      leadershipSummaryHoursBefore: Number(body.leadershipSummaryHoursBefore) || 2,
      updatedBy: user.id,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "remind_pending" || action === "follow_up") {
    const planKey = String(body.planKey ?? "").trim();
    const plans = await listWorshipPlans({ status: "published" });
    const plan = plans.find((entry) => choirPlanKey(entry.serviceDate, entry.serviceTime) === planKey);
    if (!plan) return NextResponse.json({ error: "Plan not found." }, { status: 404 });
    const userIds = Array.isArray(body.userIds)
      ? body.userIds.map(String).filter(Boolean)
      : undefined;
    const result = await remindPendingPreparationMembers({
      actor: user,
      plan,
      userIds: action === "follow_up" ? userIds : undefined,
    });
    return NextResponse.json({ ok: true, result });
  }

  if (action === "preview") {
    const planKey = String(body.planKey ?? "").trim();
    const plans = await listWorshipPlans({ status: "published" });
    const plan = plans.find((entry) => choirPlanKey(entry.serviceDate, entry.serviceTime) === planKey);
    if (!plan) return NextResponse.json({ error: "Plan not found." }, { status: 404 });
    return NextResponse.json({ preview: await previewPreparationReminderCopy(plan) });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
