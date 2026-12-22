import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { FinanceAuthError, getFinanceActor } from "@/lib/finance-team/access-server";
import { denverClock } from "@/lib/covenant-partners/logic";
import { CovenantInputError } from "@/lib/covenant-partners/server";
import * as covenant from "@/lib/covenant-partners/server";

async function actorFromRequest() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) return { error: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  const actor = await getFinanceActor(user);
  if (!actor) return { error: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  return { actor };
}

function denied(error: unknown) {
  if (error instanceof FinanceAuthError) return NextResponse.json({ error: error.message }, { status: 403 });
  if (error instanceof CovenantInputError) return NextResponse.json({ error: error.message }, { status: 400 });
  console.error("[covenant]", error);
  return NextResponse.json({ error: "Covenant request failed." }, { status: 500 });
}

export async function GET(request: Request) {
  const auth = await actorFromRequest();
  if (auth.error) return auth.error;
  const url = new URL(request.url);
  const period = url.searchParams.get("period") || denverClock().periodKey;
  const view = url.searchParams.get("view") ?? "overview";
  try {
    if (url.searchParams.get("format") === "csv" || url.searchParams.get("format") === "pdf") {
      const report = await covenant.covenantReport(auth.actor, period);
      if (url.searchParams.get("format") === "csv") {
        return new NextResponse(covenant.covenantCsv(report), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="covenant-${period}.csv"` } });
      }
      const pdf = await covenant.covenantPdf(report, new Date().toISOString().slice(0, 10));
      return new NextResponse(Buffer.from(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="covenant-${period}.pdf"`,
          "Cache-Control": "private, no-store",
          "Pragma": "no-cache",
          "X-Robots-Tag": "noindex",
        },
      });
    }
    if (view === "overview") return NextResponse.json({ overview: await covenant.covenantOverview(auth.actor, period), settings: await covenant.covenantSettings() });
    if (view === "partners") return NextResponse.json(await covenant.covenantPartnerDirectory(auth.actor, period), { headers: { "Cache-Control": "private, no-store" } });
    if (view === "followup") return NextResponse.json({ partners: await covenant.listCovenantPartners(auth.actor, period) });
    if (view === "partner") return NextResponse.json({ partner: await covenant.getCovenantPartner(auth.actor, url.searchParams.get("id") ?? "", period) });
    if (view === "member") return NextResponse.json({ partnership: await covenant.covenantMemberPreview(auth.actor, url.searchParams.get("userId") ?? "") });
    if (view === "enroll-preview") return NextResponse.json({ preview: await covenant.previewEnrollmentContributions(auth.actor, url.searchParams.get("userId") ?? "", url.searchParams.get("start") ?? "", Number(url.searchParams.get("commitmentCents") ?? 0) || undefined) });
    if (view === "gifts") return NextResponse.json({ gifts: await covenant.searchCovenantGifts(auth.actor, url.searchParams.get("id") ?? "", { reference: url.searchParams.get("reference") ?? "", method: url.searchParams.get("method") ?? "", givenOn: url.searchParams.get("givenOn") ?? "", amountCents: Number(url.searchParams.get("amountCents") ?? 0) || undefined, fund: url.searchParams.get("fund") ?? "" }) });
    if (view === "queue") return NextResponse.json(await covenant.covenantQueue(auth.actor));
    if (view === "messages") return NextResponse.json({ messages: await covenant.listCovenantMessages(auth.actor), settings: await covenant.covenantSettings(), overview: await covenant.covenantOverview(auth.actor, period) });
    if (view === "report") return NextResponse.json({ report: await covenant.covenantReport(auth.actor, period) });
    if (view === "settings") return NextResponse.json({ settings: await covenant.covenantSettings(), templates: await covenant.listCovenantTemplates(auth.actor) });
    return NextResponse.json({ error: "Unknown covenant view." }, { status: 404 });
  } catch (error) {
    return denied(error);
  }
}

export async function POST(request: Request) {
  const auth = await actorFromRequest();
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const action = String(body.action ?? "");
  try {
    if (action === "enroll") return NextResponse.json(await covenant.enrollCovenantPartner(auth.actor, body));
    if (action === "update") return NextResponse.json({ partner: await covenant.updateCovenantPartner(auth.actor, String(body.partnershipId ?? ""), body) });
    if (action === "status") return NextResponse.json({ partner: await covenant.setCovenantStatus(auth.actor, String(body.partnershipId ?? ""), body.status) });
    if (action === "commitment") return NextResponse.json({ commitment: await covenant.addCovenantCommitment(auth.actor, String(body.partnershipId ?? ""), Number(body.amountCents), String(body.effectiveOn ?? ""), body.note ? String(body.note) : undefined) });
    if (action === "allocate") return NextResponse.json({ allocation: await covenant.allocateCovenantGift(auth.actor, body) });
    if (action === "match") return NextResponse.json(await covenant.matchPartnerGifts(auth.actor, String(body.partnershipId ?? "")));
    if (action === "reconcile") return NextResponse.json(await covenant.reconcilePartnerContributions(auth.actor, String(body.partnershipId ?? ""), body.periodKey ? String(body.periodKey) : undefined));
    if (action === "record-gift") return NextResponse.json(await covenant.recordCovenantContribution(auth.actor, body));
    if (action === "match-gift") return NextResponse.json({ allocation: await covenant.allocateCovenantGift(auth.actor, { ...body, rejectExisting: true }) });
    if (action === "correct-allocation") return NextResponse.json({ allocation: await covenant.correctCovenantAllocation(auth.actor, String(body.allocationId ?? ""), { action: body.correction === "move" ? "move" : "void", periodKey: body.periodKey ? String(body.periodKey) : null, reason: String(body.reason ?? "") }) });
    if (action === "test") return NextResponse.json(await covenant.sendCovenantTest(auth.actor, String(body.kind ?? "gentle"), String(body.channel ?? "inbox")));
    if (action === "note") return NextResponse.json(await covenant.sendCovenantPersonal(auth.actor, String(body.partnershipId ?? ""), String(body.note ?? "")));
    if (action === "family") return NextResponse.json(await covenant.openCovenantFamily(auth.actor));
    if (action === "template") return NextResponse.json({ template: await covenant.saveCovenantTemplate(auth.actor, String(body.key ?? ""), String(body.draftBody ?? ""), Boolean(body.approve)) });
    if (action === "settings") return NextResponse.json({ settings: await covenant.saveCovenantSettings(auth.actor, body.values ?? {}) });
    return NextResponse.json({ error: "Unknown covenant action." }, { status: 404 });
  } catch (error) {
    return denied(error);
  }
}
