import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  completeDailyChallenge,
  favoriteDailyChallenge,
  getDailyChallenge,
  inviteDailyPartner,
  setDailyReminder,
} from "@/lib/couple-daily-server";

async function actor() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return getUserFromSession(token);
}

export async function GET() {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    return NextResponse.json(await getDailyChallenge(user));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not open today's practice." },
      { status: 403 },
    );
  }
}

export async function POST(request: Request) {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  try {
    const action = String(body.action ?? "");
    if (action === "complete") return NextResponse.json(await completeDailyChallenge(user));
    if (action === "replay") return NextResponse.json(await getDailyChallenge(user, { replay: true }));
    if (action === "favorite") return NextResponse.json(await favoriteDailyChallenge(user, String(body.contentId ?? "")));
    if (action === "reminder") return NextResponse.json(await setDailyReminder(user, body.enabled === true));
    if (action === "invite") return NextResponse.json(await inviteDailyPartner(user));
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update today's practice." },
      { status: 400 },
    );
  }
}
