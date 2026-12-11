import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  birthdayCenterSnapshot,
  canManageBirthdays,
  previewCelebration,
  publishBirthdayRun,
  saveBirthdayOperations,
  saveBirthdayTemplate,
  saveAdministrativeBirthday,
  saveGuardianConsent,
  saveParishStanding,
  savePrivacyException,
} from "@/lib/birthday-server";
import { BirthdayEntryError } from "@/lib/birthday-admin-entry";
import { sendBirthdayProfileCampaign } from "@/lib/birthday-profile-campaign-server";

export const runtime = "nodejs";

function json(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

async function actor() {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) return { user: null, allowed: false };
  return { user, allowed: await canManageBirthdays(user) };
}

export async function GET() {
  const access = await actor();
  if (!access.user) return json({ error: "Sign in required." }, 401);
  if (!access.allowed) return json({ error: "Only the Senior Pastor or an authorized administrator can open this center." }, 403);
  return json(await birthdayCenterSnapshot());
}

export async function POST(request: Request) {
  const access = await actor();
  if (!access.user) return json({ error: "Sign in required." }, 401);
  if (!access.allowed) return json({ error: "Only the Senior Pastor or an authorized administrator can change celebrations." }, 403);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "Invalid request." }, 400);
  const action = String((body as { action?: unknown }).action ?? "");
  try {
    if (action === "preview") {
      return json(await previewCelebration(access.user.id, String((body as { userId?: unknown }).userId ?? "")));
    }
    if (action === "publish") {
      const result = await publishBirthdayRun({
        actorId: access.user.id,
        mode: "manual",
        manualUserId: String((body as { userId?: unknown }).userId ?? ""),
      });
      return json(result, result.blocked ? 409 : 200);
    }
    if (action === "template") {
      await saveBirthdayTemplate(access.user.id, String((body as { id?: unknown }).id ?? ""), String((body as { body?: unknown }).body ?? ""));
      return json({ ok: true });
    }
    if (action === "operations") {
      const source = body as { policy?: unknown; paused?: unknown };
      await saveBirthdayOperations(access.user.id, {
        policy: source.policy ? String(source.policy) : undefined,
        paused: typeof source.paused === "boolean" ? source.paused : undefined,
      });
      return json({ ok: true });
    }
    if (action === "standing") {
      await saveParishStanding(access.user.id, String((body as { userId?: unknown }).userId ?? ""), String((body as { standing?: unknown }).standing ?? ""));
      return json({ ok: true });
    }
    if (action === "guardian") {
      await saveGuardianConsent(access.user.id, String((body as { userId?: unknown }).userId ?? ""), Boolean((body as { consent?: unknown }).consent));
      return json({ ok: true });
    }
    if (action === "privacy") {
      await savePrivacyException(access.user.id, String((body as { userId?: unknown }).userId ?? ""), Boolean((body as { exception?: unknown }).exception));
      return json({ ok: true });
    }
    if (action === "record-birthday") {
      const source = body as { userId?: unknown; month?: unknown; day?: unknown; informationSource?: unknown; confirmCorrection?: unknown };
      const saved = await saveAdministrativeBirthday(access.user.id, {
        userId: String(source.userId ?? ""),
        month: Number(source.month),
        day: Number(source.day),
        informationSource: String(source.informationSource ?? ""),
        confirmCorrection: source.confirmCorrection === true,
      });
      return json(saved);
    }
    if (action === "send-profile-campaign") {
      if ((body as { confirm?: unknown }).confirm !== "send") {
        return json({ error: "Confirm the send before notifying members." }, 400);
      }
      return json(await sendBirthdayProfileCampaign(access.user.id));
    }
    return json({ error: "Unknown action." }, 400);
  } catch (error) {
    if (error instanceof BirthdayEntryError && error.code === "confirm_correction") {
      return json({ error: error.message, code: error.code, month: error.previous?.month, day: error.previous?.day }, 409);
    }
    return json({ error: error instanceof Error ? error.message : "Could not save." }, 400);
  }
}
