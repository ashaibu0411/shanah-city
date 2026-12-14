import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  advanceCoupleGame,
  favoriteCoupleGame,
  getCoupleGamesHome,
  openCoupleGame,
  respondToCoupleGame,
  saveCoupleGameToCalendar,
  setCoupleGameMood,
  spinCoupleGame,
  startCoupleGame,
  submitCoupleGameAnswer,
} from "@/lib/couple-game-engine-server";

async function actor() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return getUserFromSession(token);
}

export async function GET(request: Request) {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const sessionId = new URL(request.url).searchParams.get("session");
  try {
    if (sessionId) {
      const opened = await openCoupleGame(user, sessionId);
      return NextResponse.json(opened);
    }
    return NextResponse.json(await getCoupleGamesHome(user));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not open the game." },
      { status: 403 },
    );
  }
}

export async function POST(request: Request) {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action ?? "");
  const sessionId = String(body.sessionId ?? "");
  try {
    if (action === "start") return NextResponse.json(await startCoupleGame(user, body));
    if (action === "accept" || action === "decline") {
      return NextResponse.json(await respondToCoupleGame(user, sessionId, action));
    }
    if (action === "spin") return NextResponse.json(await spinCoupleGame(user, sessionId));
    if (action === "submit") return NextResponse.json(await submitCoupleGameAnswer(user, sessionId, body));
    if (action === "advance") return NextResponse.json(await advanceCoupleGame(user, sessionId));
    if (action === "favorite") return NextResponse.json(await favoriteCoupleGame(user, String(body.formatId ?? "")));
    if (action === "mood") return NextResponse.json(await setCoupleGameMood(user, String(body.mood ?? "")));
    if (action === "calendar") return NextResponse.json(await saveCoupleGameToCalendar(user, sessionId, body));
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Something went wrong." },
      { status: 400 },
    );
  }
}
