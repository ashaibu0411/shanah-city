import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { birthdayPublishResult } from "@/lib/birthday-center";
import { readBirthdayPreferences, saveOwnBirthday } from "@/lib/birthday-server";
import { denverIsoDate } from "@/lib/finance-team/periods";

export const runtime = "nodejs";

function json(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

async function member() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return getUserFromSession(token);
}

export async function GET(request: Request) {
  const user = await member();
  if (!user) return json({ error: "Sign in required." }, 401);
  const url = new URL(request.url);
  const requested = url.searchParams.get("userId");
  if (requested && requested !== user.id) return json({ error: "You can only see your own birthday." }, 403);
  return json({
    birthday: await readBirthdayPreferences(user.id),
    publishing: birthdayPublishResult(denverIsoDate()),
  });
}

export async function POST(request: Request) {
  const user = await member();
  if (!user) return json({ error: "Sign in required." }, 401);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "Invalid request." }, 400);
  const source = body as { userId?: unknown; month?: unknown; day?: unknown; keepPrivate?: unknown; shareInCommunity?: unknown; notifyInApp?: unknown; isMinor?: unknown };
  if (source.userId && String(source.userId) !== user.id) return json({ error: "You can only save your own birthday." }, 403);
  try {
    const birthday = await saveOwnBirthday(user.id, {
      month: Number(source.month),
      day: Number(source.day),
      keepPrivate: source.keepPrivate !== undefined ? Boolean(source.keepPrivate) : undefined,
      shareInCommunity: source.shareInCommunity !== undefined ? Boolean(source.shareInCommunity) : undefined,
      notifyInApp: Boolean(source.notifyInApp),
      isMinor: Boolean(source.isMinor),
    });
    return json({ birthday, publishing: birthdayPublishResult(denverIsoDate()) });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Choose a real month and day." }, 400);
  }
}
