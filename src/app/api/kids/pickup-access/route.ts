import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { pickupPhoneMatches, readKidsPickupToken } from "@/lib/kids-pickup-access";
import { enforceRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit-server";

export async function POST(request: Request) {
  const limit = await enforceRateLimit(`pickup-access:${getClientIp(request)}`, { limit: 8, windowSeconds: 15 * 60 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);
  const body = await request.json().catch(() => null);
  const checkInId = readKidsPickupToken(String(body?.token ?? ""), process.env.FINANCE_RECEIPT_LINK_SECRET ?? "");
  if (!checkInId) return NextResponse.json({ error: "This pickup link is not valid." }, { status: 404 });
  const checkIn = await prisma.kidCheckIn.findUnique({ where: { id: checkInId } });
  if (!checkIn || checkIn.checkedOutAt) return NextResponse.json({ error: "This pickup link is not valid." }, { status: 404 });
  const parent = checkIn.parentUserId
    ? await prisma.user.findUnique({ where: { id: checkIn.parentUserId }, select: { phone: true } })
    : null;
  const authorized = Array.isArray(checkIn.authorizedPickup)
    ? checkIn.authorizedPickup as { phone?: string | null }[]
    : [];
  const matched = pickupPhoneMatches({
    entered: String(body?.phone ?? ""),
    parentPhone: parent?.phone,
    authorizedPhones: authorized.map((contact) => contact.phone),
  });
  if (!matched) return NextResponse.json({ error: "That number does not match this pickup." }, { status: 403 });
  return NextResponse.json({ securityCode: checkIn.securityCode });
}
