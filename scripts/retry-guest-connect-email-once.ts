/**
 * One-off: retry Resend admin + ack for a guest submission (production-safe).
 * Usage: npx tsx scripts/retry-guest-connect-email-once.ts [guestId]
 */
import { retryGuestSubmissionNotifications } from "../src/lib/guest-submission-notify-server";

const guestId = process.argv[2]?.trim() || "guest-1796055873699-t4rmw";

async function main() {
  const result = await retryGuestSubmissionNotifications(guestId, {
    forceAdmin: true,
    forceAck: true,
  });
  if (!result) {
    console.error("Guest not found or missing email:", guestId);
    process.exit(1);
  }
  console.log(JSON.stringify({ guestId, ...result }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});