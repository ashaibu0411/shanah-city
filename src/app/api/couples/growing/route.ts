import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  advanceScripturePlan,
  bookmarkGrowingDay,
  completeGrowingDay,
  convertAnsweredPrayerToTestimony,
  favoriteGrowingDay,
  getGrowingHome,
  getScriptureTogether,
  importGrowingDays,
  inviteGrowingDay,
  listGrowingSeriesForMember,
  listTestimoniesForUser,
  markPrayedForEntry,
  openGrowingDay,
  savePrayerAltarPrefs,
  saveScriptureFavoriteForUser,
  saveScriptureReflectionForUser,
  saveTestimonyForUser,
} from "@/lib/couple-growing-server";

async function actor() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return getUserFromSession(token);
}

export async function GET(request: Request) {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const url = new URL(request.url);
  const view = url.searchParams.get("view") ?? "home";
  const dayId = url.searchParams.get("day");
  try {
    if (view === "series") return NextResponse.json(await listGrowingSeriesForMember(user));
    if (view === "day" && dayId) return NextResponse.json(await openGrowingDay(user, dayId));
    if (view === "scripture") return NextResponse.json(await getScriptureTogether(user));
    if (view === "testimonies") return NextResponse.json({ items: await listTestimoniesForUser(user) });
    return NextResponse.json(await getGrowingHome(user));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not open Growing Together." },
      { status: 400 },
    );
  }
}

export async function POST(request: Request) {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action ?? "");
  try {
    if (action === "complete-day") {
      return NextResponse.json(await completeGrowingDay(user, String(body.dayId ?? "")));
    }
    if (action === "bookmark-day") {
      return NextResponse.json(
        await bookmarkGrowingDay(user, String(body.dayId ?? ""), body.bookmarked !== false),
      );
    }
    if (action === "favorite-day") {
      return NextResponse.json(
        await favoriteGrowingDay(user, String(body.dayId ?? ""), body.favorite !== false),
      );
    }
    if (action === "invite-day") {
      return NextResponse.json(await inviteGrowingDay(user, String(body.dayId ?? "")));
    }
    if (action === "import-days") {
      return NextResponse.json(await importGrowingDays(user, Array.isArray(body.rows) ? body.rows : []));
    }
    if (action === "mark-prayed") {
      return NextResponse.json(await markPrayedForEntry(user, String(body.entryId ?? "")));
    }
    if (action === "altar-prefs") {
      return NextResponse.json(
        await savePrayerAltarPrefs(user, {
          scheduledTime: typeof body.scheduledTime === "string" ? body.scheduledTime : null,
          reminderEnabled: Boolean(body.reminderEnabled),
        }),
      );
    }
    if (action === "scripture-favorite") {
      return NextResponse.json(
        await saveScriptureFavoriteForUser(user, {
          reference: String(body.reference ?? ""),
          translation: typeof body.translation === "string" ? body.translation : undefined,
          note: typeof body.note === "string" ? body.note : undefined,
          shared: Boolean(body.shared),
        }),
      );
    }
    if (action === "scripture-reflect") {
      return NextResponse.json(
        await saveScriptureReflectionForUser(user, {
          reference: String(body.reference ?? ""),
          translation: typeof body.translation === "string" ? body.translation : undefined,
          body: String(body.body ?? ""),
          shared: Boolean(body.shared),
          id: typeof body.id === "string" ? body.id : undefined,
        }),
      );
    }
    if (action === "scripture-advance") {
      return NextResponse.json(await advanceScripturePlan(user));
    }
    if (action === "testimony-save") {
      return NextResponse.json(await saveTestimonyForUser(user, body));
    }
    if (action === "testimony-from-prayer") {
      return NextResponse.json(
        await convertAnsweredPrayerToTestimony(user, {
          prayerId: String(body.prayerId ?? ""),
          title: String(body.title ?? ""),
          body: String(body.body ?? ""),
        }),
      );
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save." },
      { status: 400 },
    );
  }
}
