import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  canAccessWorshipPlanner,
  canManageWorshipPlan,
  canViewWorshipServicePlan,
  getConfiguredWorshipGroupId,
} from "@/lib/worship-access-server";
import {
  WORSHIP_SERVICE_SCHEDULE,
  WORSHIP_SERVICE_TIMES,
  clonePlanContent,
  normalizeTeam,
  serviceDateTimeLabel,
  suggestedRehearsalDate,
  type WorshipServicePlan,
  type WorshipServiceTime,
  type WorshipSong,
  type WorshipTeamMember,
} from "@/lib/worship-types";
import {
  deleteWorshipPlan,
  findPreviousWorshipPlan,
  getWorshipPlan,
  listWorshipPlans,
  saveWorshipPlan,
  updateWorshipMemberStatus,
} from "@/lib/worship-server";
import {
  removeChoirCalendarForWorshipPlan,
  syncChoirCalendarForWorshipPlan,
} from "@/lib/choir-calendar-sync-server";
import { publishWorshipPlanNotifications } from "@/lib/worship-notify-server";
import { trackLibrarySongUsage } from "@/lib/worship-library-usage-server";
import {
  reviewMemberPracticeStem,
  reviewMemberSuggestion,
  submitMemberSuggestion,
} from "@/lib/worship-member-actions-server";
import { getEvents } from "@/lib/event-server";
import { getGroupDetail } from "@/lib/group-server";
import { getUserById, getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { coerceWorshipServiceTime } from "@/lib/worship-plan-event-resolve";
import { syncServiceScheduleFromWorshipTeam } from "@/lib/worship-schedule-sync-server";

async function requireWorshipAccess() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    return { error: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  }

  if (!(await canAccessWorshipPlanner(user))) {
    return {
      error: NextResponse.json(
        {
          error:
            "Join Shanah Worship (Choir) under Groups to access the worship planner.",
        },
        { status: 403 },
      ),
    };
  }

  return { user };
}

function parseSongs(body: Record<string, unknown>): WorshipSong[] {
  if (!Array.isArray(body.songs)) return [];
  return body.songs as WorshipSong[];
}

function parseTeam(body: Record<string, unknown>): WorshipTeamMember[] {
  if (!Array.isArray(body.team)) return [];
  return normalizeTeam(body.team as WorshipTeamMember[]);
}

function canViewPlan(canManage: boolean, plan: Pick<WorshipServicePlan, "status">) {
  return canViewWorshipServicePlan(canManage, plan);
}

export async function GET(request: Request) {
  const auth = await requireWorshipAccess();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const serviceDate = searchParams.get("serviceDate") ?? undefined;
  const serviceTime = searchParams.get("serviceTime") ?? undefined;
  const since = searchParams.get("since") ?? undefined;
  const until = searchParams.get("until") ?? undefined;
  const roster = searchParams.get("roster") === "1";
  const calendarEvents = searchParams.get("calendarEvents") === "1";
  const canManage = await canManageWorshipPlan(auth.user!);

  if (calendarEvents) {
    if (!canManage) {
      return NextResponse.json({ error: "Worship leader access required." }, { status: 403 });
    }
    const events = await getEvents({ groupId: getConfiguredWorshipGroupId() });
    const today = new Date().toISOString().slice(0, 10);
    return NextResponse.json({
      events: events.filter((event) => !event.date || event.date >= today),
    });
  }

  if (roster) {
    if (!canManage) {
      return NextResponse.json({ error: "Worship leader access required." }, { status: 403 });
    }

    const group = await getGroupDetail(getConfiguredWorshipGroupId(), auth.user!.id);
    const baseMembers = group?.members ?? [];
    const enriched = await Promise.all(
      baseMembers.map(async (member) => {
        try {
          const account = await getUserById(member.id);
          return {
            ...member,
            photoUrl: account?.avatarUrl?.trim() || null,
            partRole: null as string | null,
            roleLabel: member.isAdmin
              ? "Worship leader"
              : member.isAssistantLeader
                ? "Assistant leader"
                : "Team member",
          };
        } catch {
          return {
            ...member,
            photoUrl: null as string | null,
            partRole: null as string | null,
            roleLabel: "Team member",
          };
        }
      }),
    );
    return NextResponse.json({
      members: enriched,
      roles: [
        { value: "worship-leader", label: "Worship leader" },
        { value: "singer", label: "Singer" },
        { value: "musician", label: "Musician" },
        { value: "tech", label: "Tech / media" },
        { value: "other", label: "Other" },
      ],
      serviceTimes: WORSHIP_SERVICE_TIMES,
      serviceSchedule: WORSHIP_SERVICE_SCHEDULE,
    });
  }

  if (serviceDate && serviceTime) {
    const normalizedTime = coerceWorshipServiceTime(serviceTime);
    let plan = await getWorshipPlan(serviceDate, normalizedTime);
    if (!plan && normalizedTime !== serviceTime) {
      plan = await getWorshipPlan(serviceDate, serviceTime);
    }
    if (!plan) {
      return NextResponse.json({ plan: null, canManage });
    }

    if (!canViewPlan(canManage, plan)) {
      return NextResponse.json({ plan: null, canManage, hidden: true, hiddenReason: "draft" });
    }

    return NextResponse.json({ plan, canManage });
  }

  const plans = await listWorshipPlans({ since, until });
  const visiblePlans = plans.filter((plan) => canViewPlan(canManage, plan));

  return NextResponse.json({ plans: visiblePlans, canManage });
}

export async function POST(request: Request) {
  const auth = await requireWorshipAccess();
  if (auth.error) return auth.error;

  const body = await request.json();
  const action = String(body.action ?? "save");
  const serviceDate = String(body.serviceDate ?? "").trim();
  const serviceTime = String(body.serviceTime ?? "").trim() as WorshipServiceTime;

  if (!serviceDate || !serviceTime) {
    return NextResponse.json({ error: "Service date and time are required." }, { status: 400 });
  }

  const canManage = await canManageWorshipPlan(auth.user!);

  try {
    if (
      action === "mark_ready" ||
      action === "toggle_song" ||
      action === "submit_suggestion" ||
      action === "review_suggestion" ||
      action === "review_stem"
    ) {
      if (action === "submit_suggestion") {
        const plan = await submitMemberSuggestion({
          serviceDate,
          serviceTime,
          userId: auth.user!.id,
          userName: auth.user!.name,
          songId: body.songId ? String(body.songId) : undefined,
          songTitle: body.songTitle ? String(body.songTitle) : undefined,
          partRole: body.partRole ? String(body.partRole) : undefined,
          notes: String(body.notes ?? ""),
        });

        if (!plan || !canViewPlan(canManage, plan)) {
          return NextResponse.json({ error: "Plan not available." }, { status: 403 });
        }

        return NextResponse.json({ plan });
      }

      if (action === "review_suggestion") {
        if (!canManage) {
          return NextResponse.json({ error: "Worship leader access required." }, { status: 403 });
        }

        const plan = await reviewMemberSuggestion({
          serviceDate,
          serviceTime,
          suggestionId: String(body.suggestionId ?? ""),
          action: body.decision === "dismiss" ? "dismiss" : "approve",
          reviewer: { id: auth.user!.id, name: auth.user!.name },
        });

        if (!plan) {
          return NextResponse.json({ error: "Suggestion not found." }, { status: 404 });
        }

        return NextResponse.json({ plan });
      }

      if (action === "review_stem") {
        if (!canManage) {
          return NextResponse.json({ error: "Worship leader access required." }, { status: 403 });
        }

        const plan = await reviewMemberPracticeStem({
          serviceDate,
          serviceTime,
          songId: String(body.songId ?? ""),
          partRole: String(body.partRole ?? ""),
          action: body.decision === "remove" ? "remove" : "approve",
        });

        if (!plan) {
          return NextResponse.json({ error: "Recording not found." }, { status: 404 });
        }

        return NextResponse.json({ plan });
      }

      const plan = await updateWorshipMemberStatus({
        serviceDate,
        serviceTime,
        userId: auth.user!.id,
        ready: action === "mark_ready" ? Boolean(body.ready) : undefined,
        songId: action === "toggle_song" ? String(body.songId ?? "") : undefined,
        prepared: action === "toggle_song" ? Boolean(body.prepared) : undefined,
      });

      if (!plan) {
        return NextResponse.json(
          { error: "You are not on the team for this service plan." },
          { status: 404 },
        );
      }

      if (!canViewPlan(canManage, plan)) {
        return NextResponse.json({ error: "Plan not available." }, { status: 403 });
      }

      return NextResponse.json({ plan });
    }

    if (!canManage) {
      return NextResponse.json({ error: "Worship leader access required." }, { status: 403 });
    }

    if (action === "delete") {
      const existing = await getWorshipPlan(serviceDate, serviceTime);
      const removed = await deleteWorshipPlan(serviceDate, serviceTime);
      if (!removed) {
        return NextResponse.json({ error: "Service plan not found." }, { status: 404 });
      }
      if (existing) {
        await removeChoirCalendarForWorshipPlan(existing);
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "copy_from_previous") {
      const source = await findPreviousWorshipPlan(serviceDate, serviceTime);
      if (!source) {
        return NextResponse.json(
          { error: "No previous service plan found for this time slot." },
          { status: 404 },
        );
      }

      const cloned = clonePlanContent(source);
      const plan = await saveWorshipPlan({
        serviceDate,
        serviceTime,
        title: cloned.title,
        songs: cloned.songs,
        team: cloned.team,
        rehearsalNotes: cloned.rehearsalNotes,
        rehearsalDate: suggestedRehearsalDate(serviceDate),
        rehearsalTime: source.rehearsalTime ?? "19:00",
        status: "draft",
        actor: { id: auth.user!.id, name: auth.user!.name },
      });

      return NextResponse.json({
        plan,
        copiedFrom: serviceDateTimeLabel(source.serviceDate, source.serviceTime),
      });
    }

    if (action === "copy_to_time") {
      const targetServiceTime = String(body.targetServiceTime ?? "").trim();
      if (!targetServiceTime) {
        return NextResponse.json({ error: "Target service time is required." }, { status: 400 });
      }
      if (targetServiceTime === serviceTime) {
        return NextResponse.json(
          { error: "Choose a different service time." },
          { status: 400 },
        );
      }

      const existingTarget = await getWorshipPlan(serviceDate, targetServiceTime);
      if (
        existingTarget &&
        (existingTarget.songs.length > 0 || existingTarget.team.length > 0) &&
        !body.overwrite
      ) {
        return NextResponse.json(
          {
            error: `${serviceDateTimeLabel(serviceDate, targetServiceTime)} already has a plan.`,
            needsOverwrite: true,
          },
          { status: 409 },
        );
      }

      const savedSource = await getWorshipPlan(serviceDate, serviceTime);
      const sourceContent = savedSource ?? {
        songs: parseSongs(body),
        team: parseTeam(body),
        title: body.title ? String(body.title).trim() : undefined,
        rehearsalNotes: body.rehearsalNotes ? String(body.rehearsalNotes).trim() : undefined,
        rehearsalTime: body.rehearsalTime ? String(body.rehearsalTime).trim() : undefined,
      };

      if (sourceContent.songs.length === 0 && sourceContent.team.length === 0) {
        return NextResponse.json(
          { error: "Add songs or team members before copying to another service." },
          { status: 400 },
        );
      }

      const cloned = clonePlanContent(sourceContent);
      const plan = await saveWorshipPlan({
        serviceDate,
        serviceTime: targetServiceTime,
        title: cloned.title,
        songs: cloned.songs,
        team: cloned.team,
        rehearsalNotes: cloned.rehearsalNotes,
        rehearsalDate: suggestedRehearsalDate(serviceDate),
        rehearsalTime: savedSource?.rehearsalTime ?? sourceContent.rehearsalTime ?? "19:00",
        status: "draft",
        actor: { id: auth.user!.id, name: auth.user!.name },
      });

      return NextResponse.json({
        plan,
        copiedFrom: serviceDateTimeLabel(serviceDate, serviceTime),
        copiedTo: serviceDateTimeLabel(serviceDate, targetServiceTime),
      });
    }

    let planStatus: "draft" | "published" = "draft";
    if (action === "publish" || action === "sync_choir_calendar") {
      planStatus = "published";
    } else if (action === "unpublish") {
      planStatus = "draft";
    } else if (body.status === "published") {
      planStatus = "published";
    }

    const parsedTeam = parseTeam(body);
    const uploadDutyUserId = body.uploadDutyUserId
      ? String(body.uploadDutyUserId).trim()
      : undefined;
    const uploadDutyMember = uploadDutyUserId
      ? parsedTeam.find((member) => member.userId === uploadDutyUserId)
      : undefined;

    const plan = await saveWorshipPlan({
      serviceDate,
      serviceTime,
      title: body.title ? String(body.title).trim() : undefined,
      songs: parseSongs(body),
      team: parsedTeam,
      rehearsalNotes: body.rehearsalNotes ? String(body.rehearsalNotes).trim() : undefined,
      rehearsalDate: body.rehearsalDate ? String(body.rehearsalDate).trim() : undefined,
      rehearsalTime: body.rehearsalTime ? String(body.rehearsalTime).trim() : undefined,
      calendarEventId: body.calendarEventId ? String(body.calendarEventId).trim() : undefined,
      uploadDutyUserId: uploadDutyUserId || undefined,
      uploadDutyUserName:
        (body.uploadDutyUserName ? String(body.uploadDutyUserName).trim() : undefined) ||
        uploadDutyMember?.name,
      memberSuggestions: Array.isArray(body.memberSuggestions)
        ? (body.memberSuggestions as import("@/lib/worship-types").WorshipMemberSuggestion[])
        : undefined,
      status: planStatus,
      actor: { id: auth.user!.id, name: auth.user!.name },
    });

    if (
      (action === "publish" || action === "sync_choir_calendar") &&
      plan.status === "published"
    ) {
      const actor = { id: auth.user!.id, name: auth.user!.name };
      void publishWorshipPlanNotifications(plan, actor).catch((error) => {
        console.error("worship plan notifications failed", error);
      });
      if (action === "publish") {
        void trackLibrarySongUsage(plan.songs).catch(() => {});
        void syncServiceScheduleFromWorshipTeam(plan, actor).catch((error) => {
          console.error("worship schedule sync failed", error);
        });
      }
    }

    const calendarSynced = plan.status === "published" ? await syncChoirCalendarForWorshipPlan() : null;

    return NextResponse.json({
      plan,
      calendarSynced,
      publishSummary: {
        totalAssigned: plan.team.length,
        linkedCount: plan.team.filter(
          (member) => member.linked !== false && !String(member.userId).startsWith("guest:"),
        ).length,
        unlinkedCount: plan.team.filter(
          (member) => member.linked === false || String(member.userId).startsWith("guest:"),
        ).length,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update worship plan." },
      { status: 400 },
    );
  }
}
