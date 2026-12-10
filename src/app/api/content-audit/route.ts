import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canManageChurchEvents } from "@/lib/group-permissions-server";
import { listContentAudit } from "@/lib/content-audit";

export async function GET(request: NextRequest) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!(await canManageChurchEvents(user))) {
    return NextResponse.json({ error: "Event management permission required." }, { status: 403 });
  }
  const kind = request.nextUrl.searchParams.get("kind") === "announcement" ? "announcement" : "event";
  const targetId = String(request.nextUrl.searchParams.get("id") ?? "").slice(0, 80);
  if (!targetId) return NextResponse.json({ entries: [] });
  return NextResponse.json({ entries: await listContentAudit(kind, targetId) });
}
