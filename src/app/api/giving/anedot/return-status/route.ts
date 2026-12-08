import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { anedotReturnView } from "@/lib/anedot-return";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit-server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const url = new URL(request.url);
  const donation = url.searchParams.get("donation");
  const checkout = url.searchParams.get("checkout");
  const limitKey = user
    ? `giving:anedot:return:${user.id}`
    : donation
      ? `giving:anedot:return:ref:${donation.slice(0, 80)}`
      : checkout
        ? `giving:anedot:return:checkout:${checkout.slice(0, 80)}`
        : "";
  if (limitKey) {
    const rateLimit = await enforceRateLimit(limitKey, { limit: 40, windowSeconds: 60 });
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);
  }
  const result = await anedotReturnView({
    donationParam: donation,
    checkoutReference: checkout,
    viewerUserId: user?.id ?? null,
  });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
