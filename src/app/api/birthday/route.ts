import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { birthdayPublishResult, validBirthday } from "@/lib/birthday-center";
import { prisma } from "@/lib/db";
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
  const row = await prisma.memberBirthday.findUnique({ where: { userId: user.id } });
  return json({
    birthday: row ? { month: row.month, day: row.day } : null,
    publishing: birthdayPublishResult(denverIsoDate()),
  });
}

export async function POST(request: Request) {
  const user = await member();
  if (!user) return json({ error: "Sign in required." }, 401);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "Invalid request." }, 400);
  const source = body as { userId?: unknown; month?: unknown; day?: unknown };
  if (source.userId && String(source.userId) !== user.id) return json({ error: "You can only save your own birthday." }, 403);
  const month = Number(source.month);
  const day = Number(source.day);
  if (!validBirthday(month, day)) return json({ error: "Choose a real month and day." }, 400);
  const saved = await prisma.memberBirthday.upsert({
    where: { userId: user.id },
    create: { userId: user.id, month, day, updatedAt: new Date() },
    update: { month, day },
  });
  return json({
    birthday: { month: saved.month, day: saved.day },
    publishing: birthdayPublishResult(denverIsoDate()),
  });
}
