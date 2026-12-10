import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canUseDelegatedPermission } from "@/lib/delegated-permissions-server";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";
import { addDaysToDateKey, getDenverWeekRange } from "@/lib/denver-time";
import { recordContentAudit } from "@/lib/content-audit";
import { revalidatePath } from "next/cache";

async function editor() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) return null;
  if (await isSeniorPastorUser(user.id)) return user;
  if (await canUseDelegatedPermission(user, "announcements.manage")) return user;
  if (await canUseDelegatedPermission(user, "events.manage")) return user;
  return null;
}

function weekStartFrom(body: { offset?: unknown; weekStart?: unknown }) {
  if (typeof body.weekStart === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.weekStart)) return body.weekStart;
  const offset = body.offset === 1 ? 1 : 0;
  return addDaysToDateKey(getDenverWeekRange().since, offset * 7);
}

function revalidate() {
  revalidatePath("/calendar");
  revalidatePath("/");
  revalidatePath("/church-site");
  revalidatePath("/church-site/events");
}

export async function POST(request: Request) {
  if (["shanahcity.org", "www.shanahcity.org"].includes(new URL(request.url).hostname.toLowerCase())) {
    return NextResponse.json({ error: "Edit announcements from the Shanah City member app." }, { status: 403 });
  }
  const user = await editor();
  if (!user) return NextResponse.json({ error: "Announcement management permission required." }, { status: 403 });
  if (!useDatabase()) return NextResponse.json({ error: "Announcement storage is not configured." }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const title = String(body.title ?? "").trim().slice(0, 180);
  if (!title) return NextResponse.json({ error: "Enter an announcement title." }, { status: 400 });
  const status = body.status === "published" ? "published" : "draft";
  const card = await prisma.weeklyAnnouncement.create({
    data: {
      weekStart: weekStartFrom(body),
      eventId: body.eventId ? String(body.eventId).slice(0, 80) : null,
      title,
      body: String(body.body ?? "").trim().slice(0, 2000),
      flyerUrl: body.flyerUrl ? String(body.flyerUrl).slice(0, 400) : null,
      flyerOverride: body.flyerOverride === true,
      pinned: body.pinned === true,
      status,
      sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0,
      publishAt: body.publishAt ? new Date(String(body.publishAt)) : null,
      expiresAt: body.expiresAt ? new Date(String(body.expiresAt)) : null,
      createdBy: user.id,
      updatedBy: user.id,
    },
  });
  await recordContentAudit({
    kind: "announcement",
    targetId: card.id,
    action: status === "published" ? "publish" : "draft",
    actorId: user.id,
    detail: card.title,
  });
  revalidate();
  return NextResponse.json({ id: card.id }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (["shanahcity.org", "www.shanahcity.org"].includes(new URL(request.url).hostname.toLowerCase())) {
    return NextResponse.json({ error: "Edit announcements from the Shanah City member app." }, { status: 403 });
  }
  const user = await editor();
  if (!user) return NextResponse.json({ error: "Announcement management permission required." }, { status: 403 });
  if (!useDatabase()) return NextResponse.json({ error: "Announcement storage is not configured." }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  if (Array.isArray(body.order)) {
    const ids = body.order.map((id: unknown) => String(id));
    await Promise.all(ids.map((id: string, index: number) => prisma.weeklyAnnouncement.update({ where: { id }, data: { sortOrder: index, updatedBy: user.id } }).catch(() => undefined)));
    await recordContentAudit({ kind: "announcement", targetId: weekStartFrom(body), action: "reorder", actorId: user.id });
    revalidate();
    return NextResponse.json({ ok: true });
  }
  const id = String(body.id ?? "");
  if (!id) return NextResponse.json({ error: "Announcement id is required." }, { status: 400 });
  const existing = await prisma.weeklyAnnouncement.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Announcement not found." }, { status: 404 });
  const status = body.status === "published" || body.status === "archived" || body.status === "draft" ? body.status : undefined;
  const card = await prisma.weeklyAnnouncement.update({
    where: { id },
    data: {
      title: body.title !== undefined ? String(body.title).trim().slice(0, 180) : undefined,
      body: body.body !== undefined ? String(body.body).trim().slice(0, 2000) : undefined,
      eventId: body.eventId === null ? null : body.eventId ? String(body.eventId).slice(0, 80) : undefined,
      flyerUrl: body.flyerUrl === null ? null : body.flyerUrl ? String(body.flyerUrl).slice(0, 400) : undefined,
      flyerOverride: body.flyerOverride === undefined ? undefined : body.flyerOverride === true,
      pinned: body.pinned === undefined ? undefined : body.pinned === true,
      status,
      weekStart: body.weekStart && /^\d{4}-\d{2}-\d{2}$/.test(String(body.weekStart)) ? String(body.weekStart) : undefined,
      publishAt: body.publishAt === null ? null : body.publishAt ? new Date(String(body.publishAt)) : undefined,
      expiresAt: body.expiresAt === null ? null : body.expiresAt ? new Date(String(body.expiresAt)) : undefined,
      updatedBy: user.id,
    },
  });
  await recordContentAudit({
    kind: "announcement",
    targetId: card.id,
    action: status ?? "update",
    actorId: user.id,
    detail: card.title,
  });
  revalidate();
  return NextResponse.json({ ok: true });
}
