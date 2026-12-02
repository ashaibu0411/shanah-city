import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { canModerateMiracleWall } from "@/lib/miracle-wall-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { isMiracleWallEnabled } from "@/lib/miracle-wall-feature";
import {
  adminUpdateMiracleWallAnswered,
  listAdminMiracleWallRequests,
  moderateMiracleWallRequest,
} from "@/lib/miracle-wall-server";
import { parseMiracleWallModerationStatus } from "@/lib/miracle-wall-types";

async function requireAdmin() {
  if (!isMiracleWallEnabled()) return null;
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user || !(await canModerateMiracleWall(user))) return null;
  return user;
}

export async function GET(request: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const status = parseMiracleWallModerationStatus(params.get("status"));
  const requests = await listAdminMiracleWallRequests({
    q: params.get("q")?.trim() || undefined,
    moderationStatus: status ?? undefined,
  });
  const pendingCount = await prisma.miracleWallRequest.count({
    where: { moderationStatus: "pending" },
  });
  return NextResponse.json({ requests, pendingCount });
}

export async function PATCH(request: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const id = String(body.id ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "Request id required." }, { status: 400 });
  }

  const moderationStatus = parseMiracleWallModerationStatus(body.moderationStatus);
  if (moderationStatus) {
    const record = await moderateMiracleWallRequest(id, {
      moderationStatus,
      moderatorId: user.id,
      moderatorName: user.displayName?.trim() || user.name,
    });
    return NextResponse.json({ request: record });
  }

  if (body.isAnswered !== undefined || body.testimony !== undefined || body.answeredNote !== undefined) {
    const record = await adminUpdateMiracleWallAnswered(id, {
      isAnswered: body.isAnswered === true,
      answeredNote: body.answeredNote !== undefined ? String(body.answeredNote) : undefined,
      testimony:
        body.testimony !== undefined ? String(body.testimony).trim() || null : undefined,
    });
    if (!record) {
      return NextResponse.json({ error: "Request not found." }, { status: 404 });
    }
    return NextResponse.json({ request: record });
  }

  return NextResponse.json({ error: "No update provided." }, { status: 400 });
}