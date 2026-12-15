import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { listStoriesForLeader, moderateLoveStory } from "@/lib/couple-stories-server";

async function actor() {
  const cookieStore = await cookies();
  return getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function GET() {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    return NextResponse.json(await listStoriesForLeader(user), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not open story moderation." }, { status: 403 });
  }
}

export async function POST(request: Request) {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  try {
    return NextResponse.json(await moderateLoveStory(user, body));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not moderate that story." }, { status: 400 });
  }
}
