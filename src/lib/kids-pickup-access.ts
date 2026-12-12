import { createHmac, timingSafeEqual } from "node:crypto";
import { normalizeUsPhone } from "@/lib/sms-server";

const TOKEN_ID = /^[A-Za-z0-9_-]{4,80}$/;
/** Long enough for one service day, including a late pickup. */
export const KIDS_PICKUP_TTL_SECONDS = 60 * 60 * 18;

/** Signed with the existing receipt secret and a pickup prefix, so a receipt link cannot open a pickup code. */
export function kidsPickupToken(checkInId: string, secret: string, now = new Date()) {
  if (!secret.trim() || !TOKEN_ID.test(checkInId)) return null;
  const exp = Math.floor(now.getTime() / 1000) + KIDS_PICKUP_TTL_SECONDS;
  const payload = `pickup.${checkInId}.${exp}`;
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function readKidsPickupToken(token: string, secret: string, now = new Date()) {
  if (!secret.trim()) return null;
  const [prefix, id, expRaw, signature, extra] = token.split(".");
  if (prefix !== "pickup" || !id || !expRaw || !signature || extra) return null;
  if (!TOKEN_ID.test(id) || !/^\d{10}$/.test(expRaw)) return null;
  const exp = Number(expRaw);
  if (!Number.isSafeInteger(exp) || exp * 1000 <= now.getTime()) return null;
  const expected = createHmac("sha256", secret).update(`pickup.${id}.${expRaw}`).digest("base64url");
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  return id;
}

export function kidsPickupAccessUrl(checkInId: string, secret: string, origin = "https://shanahcity.org") {
  const token = kidsPickupToken(checkInId, secret);
  if (!token) return null;
  return `${origin.replace(/\/$/, "")}/kids-pickup/access?t=${encodeURIComponent(token)}`;
}

export function pickupPhoneMatches(input: {
  entered: string;
  parentPhone?: string | null;
  authorizedPhones?: Array<string | null | undefined>;
}) {
  const entered = normalizeUsPhone(input.entered);
  if (!entered) return false;
  const known = [input.parentPhone, ...(input.authorizedPhones ?? [])]
    .map((phone) => normalizeUsPhone(phone ?? ""))
    .filter((phone): phone is string => Boolean(phone));
  return known.includes(entered);
}
