import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import type { CoupleNotifyCategory } from "@/lib/couple-notify-types";
import { COUPLE_NOTIFY_CATEGORIES } from "@/lib/couple-notify-types";
import { getCoupleNotifyHealth, saveCoupleNotifyPrefs, sendCoupleSelfTest } from "@/lib/couple-notify-prefs";
import { recordCoupleNotificationOpened } from "@/lib/couple-partner-notify";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";

const CATEGORY_IDS = new Set<string>(COUPLE_NOTIFY_CATEGORIES.map((item) => item.id));

async function currentUser() {
  const cookieStore = await cookies();
  return getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    await assertActiveCoupleWorkspace(user);
    return NextResponse.json(await getCoupleNotifyHealth(user.id));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Couples Hub is not available." },
      { status: 403 },
    );
  }
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  try {
    const link = await assertActiveCoupleWorkspace(user);
    if (body.action === "opened") {
      await recordCoupleNotificationOpened({
        userId: user.id,
        coupleLinkId: link.id,
        path: String(body.path ?? "/couples"),
      });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "test") {
      const result = await sendCoupleSelfTest(user.id);
      return NextResponse.json({
        ok: true,
        configured: result.configured,
        sent: result.sent,
        skipped: result.skipped,
        note: result.sent > 0
          ? "The push service accepted a test for this account. That does not prove the phone displayed it."
          : result.configured
            ? "No phone accepted the test. Check permission and registration on this device."
            : "Phone alerts are not configured on this server.",
      });
    }
    const categories: Partial<Record<CoupleNotifyCategory, boolean>> = {};
    if (body.categories && typeof body.categories === "object") {
      for (const [key, value] of Object.entries(body.categories as Record<string, unknown>)) {
        if (CATEGORY_IDS.has(key) && typeof value === "boolean") {
          categories[key as CoupleNotifyCategory] = value;
        }
      }
    }
    const preferences = await saveCoupleNotifyPrefs(user.id, {
      devicePush: typeof body.devicePush === "boolean" ? body.devicePush : undefined,
      categories,
      quietEnabled: typeof body.quietEnabled === "boolean" ? body.quietEnabled : undefined,
      quietStart: typeof body.quietStart === "string" ? body.quietStart : undefined,
      quietEnd: typeof body.quietEnd === "string" ? body.quietEnd : undefined,
    });
    return NextResponse.json({ preferences });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save notification preferences." },
      { status: 400 },
    );
  }
}
