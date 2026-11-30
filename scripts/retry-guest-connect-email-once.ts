/**
 * One-off: retry guest Connect notifications (failed channels only by default).
 * Usage:
 *   npx tsx scripts/retry-guest-connect-email-once.ts [guestId]
 *   npx tsx scripts/retry-guest-connect-email-once.ts [guestId] --force-admin --force-ack
 */
import { existsSync, readFileSync } from "node:fs";

function loadEnvFile(path: string, override = false) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (override || !process.env[key]) process.env[key] = value;
  }
}

const PRODUCTION_SEND_KEYS = new Set([
  "RESEND_API_KEY",
  "RESEND_FROM_EMAIL",
  "PASSWORD_RESET_FROM_EMAIL",
  "FIREBASE_SERVICE_ACCOUNT_JSON",
  "APNS_KEY_P8",
  "APNS_KEY_ID",
  "APNS_TEAM_ID",
  "APNS_BUNDLE_ID",
  "APNS_PRODUCTION",
  "VAPID_PRIVATE_KEY",
  "NEXT_PUBLIC_VAPID_PUBLIC_KEY",
  "VAPID_SUBJECT",
]);

function loadProductionSendEnv(path: string) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!PRODUCTION_SEND_KEYS.has(key)) continue;
    process.env[key] = trimmed.slice(eq + 1).trim();
  }
}

loadEnvFile(".env");
loadEnvFile(".env.local");
loadProductionSendEnv(".env.production.local");

import { retryGuestSubmissionNotifications } from "../src/lib/guest-submission-notify-server";

const argv = process.argv.slice(2);
const guestId = argv.find((arg) => !arg.startsWith("--"))?.trim() || "guest-1796055873699-t4rmw";
const forceAdmin = argv.includes("--force-admin");
const forceAck = argv.includes("--force-ack");

async function main() {
  const result = await retryGuestSubmissionNotifications(guestId, {
    ...(forceAdmin ? { forceAdmin: true } : {}),
    ...(forceAck ? { forceAck: true } : {}),
  });
  if (!result) {
    console.error("Guest not found or missing email:", guestId);
    process.exit(1);
  }
  console.log(JSON.stringify({ guestId, forceAdmin, forceAck, ...result }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});