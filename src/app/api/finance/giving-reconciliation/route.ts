import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, getUserFromSession } from "@/lib/auth-server";
import { actorAllows, getFinanceActor } from "@/lib/finance-team/access-server";
import { canPreviewGiverMatches, matchScannedGivers, searchReconciliationGivers } from "@/lib/finance-team/giving-email-matching-server";
import { emailScanAvailability, givingEmailSameOrigin, givingEmailScanDiagnostic, GivingEmailScanError, scanGivingEmail } from "@/lib/finance-team/giving-email-graph";

import { canRecordEmailGift, confirmEmailGift } from "@/lib/finance-team/giving-email-confirmation-server";
import { EmailConfirmationError } from "@/lib/finance-team/giving-email-confirmation";
import { FinanceInputError, listEmailConfirmationFunds } from "@/lib/finance-team/workspace-server";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
async function authorize() {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) return { error: json({ error: "Sign in required." }, 401) };
  const actor = await getFinanceActor(user);
  if (!actor || !actorAllows(actor, "reconcile_view")) return { error: json({ error: "Finance reconciliation permission required." }, 403) };
  return { actor };
}
export async function GET() {
  try {
    const auth = await authorize();
    if (auth.error) return auth.error;
    const canScan = actorAllows(auth.actor, "reconcile_preview");
    const canRecord = canRecordEmailGift(auth.actor);
    const availability = emailScanAvailability();
    return json({ givingEmailAvailability: { ...availability, canScan, canMatch: canPreviewGiverMatches(auth.actor), canRecord, funds: canRecord && availability.configured ? await listEmailConfirmationFunds(auth.actor) : [] }, canReconcileView: true, canReconcilePreview: canScan, scope: actorAllows(auth.actor, "read") ? "full" : actorAllows(auth.actor, "count_read") ? "counts" : "reconcile", canManageAccess: auth.actor.canManageAccess });
  } catch { return json({ error: "Unable to check mailbox configuration." }, 500); }
}
export async function POST(request: Request) {
  try {
    const auth = await authorize();
    if (auth.error) return auth.error;
    if (!actorAllows(auth.actor, "reconcile_preview")) return json({ error: "Finance reconciliation preview permission required." }, 403);
    if (!givingEmailSameOrigin(request)) return json({ error: "A same-origin scan request is required." }, 403);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid preview request." }, 400);
    if (body.action === "search-giver") {
      if (!canPreviewGiverMatches(auth.actor)) return json({ error: "Finance read permission is required to match givers." }, 403);
      try {
        const results = await searchReconciliationGivers(auth.actor, body.query);
        return results ? json(results) : json({ error: "Enter 3–80 characters of a name, email, or phone number." }, 400);
      } catch { return json({ error: "Giver search unavailable. No records were changed." }, 503); }
    }
    if (body.action === "record") {
      try { return json(await confirmEmailGift(auth.actor, body)); }
      catch (error) {
        if (error instanceof EmailConfirmationError) return json({ error: error.message }, error.status);
        if (error instanceof FinanceInputError) return json({ error: "The payment could not be recorded. Check the giver and active fund." }, 400);
        if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) return json({ error: "A concurrent Finance change was detected. Rescan and review Activity before trying again." }, 409);
        // A lost response may follow a commit. Do not invite blind retries.
        return json({ error: "Unable to confirm the result. Check Finance Activity and rescan before attempting again." }, 503);
      }
    }
    if (body.action !== undefined && body.action !== "scan") return json({ error: "Unknown reconciliation action." }, 400);
    const availability = emailScanAvailability();
    if (!availability.configured || !availability.scanStarted) return json({ error: "The live inbox scan is not enabled." }, 409);
    if (typeof body.month !== "string") return json({ error: "Select a reporting month from January 2027 onward." }, 400);
    const scan = await scanGivingEmail(body.month);
    return json({ ...scan, matching: await matchScannedGivers(auth.actor, scan.candidates) });
  } catch (error) {
    if (error instanceof GivingEmailScanError && error.code === "invalid-month") return json({ error: "Select a reporting month from January 2027 onward." }, 400);
    if (error instanceof GivingEmailScanError && error.code === "unavailable") return json({ error: "The live inbox scan is not enabled." }, 409);
    // Only fixed, sanitized provider metadata. The client still receives the
    // generic failure; no provider response, URL, token, or receipt is logged.
    console.warn("[finance-outlook-scan]", givingEmailScanDiagnostic(error));
    return json({ error: "Outlook scan unavailable. No records were created. Check the mailbox connection and try again." }, 502);
  }
}
