import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { buildChoirHomeDashboard } from "@/lib/choir-dashboard-server";
import {
  CHOIR_PREPARATION_ITEMS,
  SHANAH_WORSHIP_GROUP_ID,
} from "@/lib/choir-group-constants";
import {
  setChoirPreparationAssistance,
  setChoirPreparationChecked,
} from "@/lib/choir-preparation-server";

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const groupId = new URL(request.url).searchParams.get("groupId")?.trim() ?? SHANAH_WORSHIP_GROUP_ID;
  try {
    const home = await buildChoirHomeDashboard(user, groupId);
    if (!home) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    return NextResponse.json({ home });
  } catch (error) {
    console.error("[choir-home]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load choir home." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const body = await request.json();
  const action = String(body.action ?? "");
  const groupId = String(body.groupId ?? SHANAH_WORSHIP_GROUP_ID).trim();

  if (groupId !== SHANAH_WORSHIP_GROUP_ID) {
    return NextResponse.json({ error: "Invalid group." }, { status: 400 });
  }

  const home = await buildChoirHomeDashboard(user, groupId);
  if (!home) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  if (action === "preparation") {
    const planKey = String(body.planKey ?? "").trim();
    const itemId = String(body.itemId ?? "").trim();
    const checked = Boolean(body.checked);

    if (!planKey || planKey !== home.preparationPlanKey) {
      return NextResponse.json({ error: "Invalid plan." }, { status: 400 });
    }

    const allowed = CHOIR_PREPARATION_ITEMS.some((item) => item.id === itemId);
    if (!allowed) {
      return NextResponse.json({ error: "Invalid checklist item." }, { status: 400 });
    }

    const next = await setChoirPreparationChecked(user.id, planKey, itemId, checked);
    return NextResponse.json({ checked: next });
  }

  if (action === "preparation_assistance") {
    const planKey = String(body.planKey ?? "").trim();
    if (!planKey || planKey !== home.preparationPlanKey) {
      return NextResponse.json({ error: "Invalid plan." }, { status: 400 });
    }
    const state = await setChoirPreparationAssistance(user.id, planKey, {
      needsAssistance: Boolean(body.needsAssistance),
      assistanceNote: body.assistanceNote != null ? String(body.assistanceNote) : null,
      assistanceFocus: body.assistanceFocus != null ? String(body.assistanceFocus) : null,
    });
    return NextResponse.json({ preparation: state });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
