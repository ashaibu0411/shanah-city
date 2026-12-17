import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canUseDelegatedPermission } from "@/lib/delegated-permissions-server";
import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { announcementFlyer } from "@/lib/event-presentation";
import { recordContentAudit } from "@/lib/content-audit";
import { getDenverWeekRange, addDaysToDateKey } from "@/lib/denver-time";
import { getEvents } from "@/lib/event-server";
import { isPublicChurchDiscoveryEvent } from "@/lib/public-church-events";
import { getDatesInMonth, isPrivateChurchCalendarEvent } from "@/lib/calendar-utils";

function selectedWeek(offset: number) {
  const current = getDenverWeekRange().since;
  const since = addDaysToDateKey(current, offset * 7);
  return { since, until: addDaysToDateKey(since, 6) };
}

async function editor() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) return null;
  if (await isSeniorPastorUser(user.id)) return user;
  if (await canUseDelegatedPermission(user, "announcements.manage")) return user;
  return null;
}

async function canEdit() {
  return Boolean(await editor());
}

function churchEventsForWeek(events: Awaited<ReturnType<typeof getEvents>>, since: string, until: string) {
  const [year, month] = since.split("-").map(Number);
  const [endYear, endMonth] = until.split("-").map(Number);
  const months: Array<[number, number]> = [[year, month - 1]];
  if (month !== endMonth || year !== endYear) months.push([endYear, endMonth - 1]);
  const items: Array<{ id: string; title: string; date: string; time: string; location: string; artwork: string; theme: string; doorsOpen: string }> = [];
  for (const event of events) {
    if (event.published === false || event.archived || isPrivateChurchCalendarEvent(event)) continue;
    for (const [y, m] of months) {
      for (const date of getDatesInMonth(event, y, m)) {
        if (date >= since && date <= until) {
          items.push({
            id: event.id,
            title: event.presentation?.displayTitle || event.title,
            date,
            time: event.time,
            location: event.location,
            artwork: event.artworkWideUrl || event.artworkBannerUrl || event.artworkSquareUrl || "",
            theme: event.presentation?.theme || "",
            doorsOpen: event.presentation?.doorsOpen || "",
          });
        }
      }
    }
  }
  return items.sort((a,b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title)).slice(0, 30);
}

export async function GET(request: NextRequest) {
  const offset = request.nextUrl.searchParams.get("offset") === "1" ? 1 : 0;
  const { since, until } = selectedWeek(offset);
  const publicWebsite = ["shanahcity.org", "www.shanahcity.org"].includes(request.nextUrl.hostname.toLowerCase());
  const manager = !publicWebsite && (await canEdit());
  const [events, bulletin, storedCards] = await Promise.all([
    getEvents({ groupId: null, includeUnpublished: manager }),
    useDatabase() ? prisma.weeklyBulletin.findUnique({ where: { weekStart: since } }) : Promise.resolve(null),
    useDatabase()
      ? prisma.weeklyAnnouncement.findMany({
          where: { weekStart: since },
          orderBy: [{ pinned: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
        })
      : Promise.resolve([]),
  ]);
  const publicEvents = publicWebsite ? events.filter(isPublicChurchDiscoveryEvent) : events;
  const excludedEventIds = new Set(publicWebsite ? events.filter(event => !isPublicChurchDiscoveryEvent(event)).map(event => event.id) : []);
  const now = new Date();
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const cards = storedCards
    .filter((card) => {
      if (manager) return true;
      if (card.eventId && excludedEventIds.has(card.eventId)) return false;
      if (card.status !== "published") return false;
      if (card.publishAt && card.publishAt > now) return false;
      if (card.expiresAt && card.expiresAt <= now) return false;
      return true;
    })
    .map((card) => {
      const event = card.eventId ? eventsById.get(card.eventId) : undefined;
      return {
        id: card.id,
        eventId: card.eventId,
        title: card.title,
        body: card.body,
        flyerUrl: announcementFlyer(card, event),
        flyerOverride: card.flyerOverride,
        sortOrder: card.sortOrder,
        pinned: card.pinned,
        status: card.status,
        publishAt: card.publishAt?.toISOString() ?? null,
        expiresAt: card.expiresAt?.toISOString() ?? null,
      };
    });
  return NextResponse.json({
    weekStart: since,
    weekEnd: until,
    canManage: manager,
    bulletin: bulletin && (bulletin.published || manager)
      ? { title: bulletin.title, body: bulletin.body, published: bulletin.published }
      : null,
    events: churchEventsForWeek(publicEvents, since, until),
    cards,
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  // Public church website is read-only; all bulletin changes originate from the member app.
  if (["shanahcity.org", "www.shanahcity.org"].includes(new URL(request.url).hostname.toLowerCase())) {
    return NextResponse.json({ error: "Edit announcements from the Shanah City member app." }, { status: 403 });
  }
  if (!(await canEdit())) return NextResponse.json({ error: "Announcement management permission required." }, { status: 403 });
  if (!useDatabase()) return NextResponse.json({ error: "Bulletin storage is not configured." }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const offset = body.offset === 1 ? 1 : 0;
  const weekStart = selectedWeek(offset).since;
  const title = String(body.title ?? "").trim().slice(0, 180);
  const content = String(body.body ?? "").trim().slice(0, 6000);
  const published = body.published !== false;
  if (!title && published) return NextResponse.json({ error: "Enter a bulletin title." }, { status: 400 });
  if (!content && published) return NextResponse.json({ error: "Enter at least one announcement." }, { status: 400 });
  await prisma.weeklyBulletin.upsert({
    where: { weekStart },
    create: { weekStart, title: title || "Weekly announcements", body: content, published },
    update: { title: title || "Weekly announcements", body: content, published },
  });
  const actor = await editor();
  if (actor) {
    await recordContentAudit({
      kind: "announcement",
      targetId: weekStart,
      action: published ? "publish-bulletin" : "draft-bulletin",
      actorId: actor.id,
      detail: title || "Weekly announcements",
    });
  }
  return NextResponse.json({ ok: true });
}
