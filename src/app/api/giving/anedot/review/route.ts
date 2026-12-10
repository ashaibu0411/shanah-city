import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { parseAnedotFundAllowlist } from "@/lib/anedot-env";
import { createAnedotGivingIntent } from "@/lib/anedot-intent-server";
import {
  anedotPastorReviewReady,
  anedotSourceCode,
  mainPageFundCheckout,
  resolveAnedotCheckoutTarget,
  type AnedotDestination,
} from "@/lib/anedot-pages";
import {
  GIVING_CHECKOUT_FREQUENCIES,
  GIVING_CHECKOUT_FUNDS,
  isRecurringCheckoutFrequency,
  type GivingCheckoutFrequency,
  type GivingFund,
} from "@/lib/giving-types";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit-server";

export const runtime = "nodejs";

function invertFundMap(map: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [anedotKey, shanahFund] of Object.entries(map)) {
    if (!out[shanahFund]) out[shanahFund] = anedotKey;
  }
  return out;
}

async function pastorOrNull() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user || !(await isSeniorPastorUser(user.id))) return null;
  return user;
}

export async function GET() {
  const pastor = await pastorOrNull();
  if (!pastor) {
    return NextResponse.json({ error: "Senior Pastor sign-in is required." }, { status: 401 });
  }
  const ready = anedotPastorReviewReady();
  return NextResponse.json(
    {
      enabled: ready,
      main: ready,
      building: ready,
      covenant: ready,
      publicEnabled: false,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

export async function POST(request: Request) {
  const pastor = await pastorOrNull();
  if (!pastor) {
    return NextResponse.json({ error: "Senior Pastor sign-in is required." }, { status: 401 });
  }
  if (!anedotPastorReviewReady()) {
    return NextResponse.json({ error: "Anedot review is not connected yet." }, { status: 503 });
  }

  const rateLimit = await enforceRateLimit(`giving:anedot:review:${pastor.id}`, {
    limit: 20,
    windowSeconds: 15 * 60,
  });
  if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);

  const body = await request.json();
  const amount = Number(body.amount);
  const fund = String(body.fund ?? "offering") as GivingFund;
  const frequency = String(body.frequency ?? "once") as GivingCheckoutFrequency;
  const coverFees = body.coverFees === true;
  if (!GIVING_CHECKOUT_FUNDS.some((option) => option.value === fund)) {
    return NextResponse.json({ error: "Choose a valid fund." }, { status: 400 });
  }
  if (!GIVING_CHECKOUT_FREQUENCIES.some((option) => option.value === frequency)) {
    return NextResponse.json({ error: "Choose a valid giving frequency." }, { status: 400 });
  }
  if (isRecurringCheckoutFrequency(frequency) && amount < 1) {
    return NextResponse.json({ error: "Enter a valid recurring amount." }, { status: 400 });
  }

  const requested = String(body.destination ?? "") as AnedotDestination;
  const destination: AnedotDestination =
    requested === "building" || requested === "covenant" || requested === "main" ? requested : fund === "building" ? "building" : "main";
  const target = resolveAnedotCheckoutTarget({ fund, destination });
  if (!target.ok) return NextResponse.json({ error: target.error }, { status: 409 });

  const fundMap = invertFundMap(parseAnedotFundAllowlist());
  const fundAnedotIdentifier = target.destination === "main" ? fundMap[target.fund] : undefined;
  if (target.destination === "main") {
    const fundReady = mainPageFundCheckout(target.fund, fundAnedotIdentifier);
    if (!fundReady.ok) return NextResponse.json({ error: fundReady.error }, { status: 409 });
  }
  const result = await createAnedotGivingIntent({
    userId: pastor.id,
    amount,
    fund: target.fund,
    frequency,
    coverFees,
    fundAnedotIdentifier,
    actionPageUrl: target.pageUrl,
    sourceCode: anedotSourceCode(target.destination),
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({
    redirectUrl: result.redirectUrl,
    intentId: result.intentId,
    checkoutReference: result.checkoutReference,
    expiresAt: result.expiresAt,
  });
}
