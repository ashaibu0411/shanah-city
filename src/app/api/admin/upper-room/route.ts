import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canLeadUpperRoom, loadUpperRoomControl, mutateUpperRoom, upperRoomPublicState } from "@/lib/upper-room/server";
import { resolveUpperRoom, type UpperRoomAction } from "@/lib/upper-room/schedule";

export const dynamic = "force-dynamic";

async function leader() {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user || !(await canLeadUpperRoom(user))) return null;
  return user;
}

export async function GET() {
  const user = await leader();
  if (!user) return NextResponse.json({ error: "Upper Room controls are limited to the Senior Pastor and administrators." }, { status: 403 });
  const control = await loadUpperRoomControl();
  const now = new Date();
  return NextResponse.json({ control, view: resolveUpperRoom(now, control), publicState: await upperRoomPublicState(now) });
}

export async function POST(request: Request) {
  const user = await leader();
  if (!user) return NextResponse.json({ error: "Upper Room controls are limited to the Senior Pastor and administrators." }, { status: 403 });
  const body = await request.json().catch(() => null);
  const action = normalizeAction(body);
  if (!action) return NextResponse.json({ error: "Choose a prayer-chain action." }, { status: 400 });
  try {
    const view = await mutateUpperRoom(new Date(), action, user.id);
    return NextResponse.json({ view });
  } catch {
    return NextResponse.json({ error: "The prayer chain control could not be saved." }, { status: 503 });
  }
}

function normalizeAction(body: unknown): UpperRoomAction | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  const type = String(record.type ?? "");
  if (type === "leaders") return { type, hour: Number(record.hour), prayer: String(record.prayer ?? ""), worship: String(record.worship ?? "") };
  if (type === "shift") return { type, minutes: Number(record.minutes) };
  if (type === "advance" || type === "archive" || type === "resume") return { type };
  if (type === "extend") return { type, minutes: Number(record.minutes) };
  if (type === "end") return { type, at: typeof record.at === "string" ? record.at : null };
  if (type === "closing") {
    const lines = (value: unknown) => String(value ?? "").split(/\r?\n/);
    return {
      type,
      title: String(record.title ?? ""),
      focus: String(record.focus ?? ""),
      scriptures: lines(record.scriptures),
      points: lines(record.points),
    };
  }
  return null;
}
