import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, getUserFromSession } from "@/lib/auth-server";
import { actorAllows, getFinanceActor } from "@/lib/finance-team/access-server";
import { emailScanAvailability, GivingEmailScanError, scanGivingEmail } from "@/lib/finance-team/giving-email-graph";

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
    return json({ givingEmailAvailability: { ...emailScanAvailability(), canScan }, canReconcileView: true, canReconcilePreview: canScan, scope: actorAllows(auth.actor, "read") ? "full" : actorAllows(auth.actor, "count_read") ? "counts" : "reconcile", canManageAccess: auth.actor.canManageAccess });
  } catch { return json({ error: "Unable to check mailbox configuration." }, 500); }
}
export async function POST(request: Request) {
  try {
    const auth = await authorize();
    if (auth.error) return auth.error;
    if (!actorAllows(auth.actor, "reconcile_preview")) return json({ error: "Finance reconciliation preview permission required." }, 403);
    if (request.headers.get("origin") !== new URL(request.url).origin || request.headers.get("x-finance-email-scan") !== "1") return json({ error: "A same-origin scan request is required." }, 403);
    const availability = emailScanAvailability();
    if (!availability.configured || !availability.scanStarted) return json({ error: "The live inbox scan is not enabled." }, 409);
    const body = await request.json().catch(() => null);
    if (!body || typeof body.month !== "string") return json({ error: "Select a reporting month from January 2027 onward." }, 400);
    return json(await scanGivingEmail(body.month));
  } catch (error) {
    if (error instanceof GivingEmailScanError && error.code === "invalid-month") return json({ error: "Select a reporting month from January 2027 onward." }, 400);
    if (error instanceof GivingEmailScanError && error.code === "unavailable") return json({ error: "The live inbox scan is not enabled." }, 409);
    return json({ error: "Outlook scan unavailable. No records were created. Check the mailbox connection and try again." }, 502);
  }
}
