import { actorAllows, type FinanceActor } from "./access-server";
import { scanGivingEmail } from "./giving-email-graph";
import { matchScannedGivers, resolveReconciliationGiver } from "./giving-email-matching-server";
import { canConfirmEmailGift, confirmedEmailDraft, EmailConfirmationError, freshReceipt, parseEmailConfirmation } from "./giving-email-confirmation";
import { noticeKey } from "./giving-email-matching";
import { recordConfirmedEmailContribution } from "./workspace-server";
import { useDatabase } from "@/lib/use-database";

export function canRecordEmailGift(actor: FinanceActor) {
  return canConfirmEmailGift(action => actorAllows(actor, action));
}
export async function confirmEmailGift(actor: FinanceActor, raw: unknown) {
  if (!canRecordEmailGift(actor)) throw new EmailConfirmationError("Finance recording and reconciliation approval permission required.", 403);
  const input = parseEmailConfirmation(raw);
  if (process.env.VERCEL_ENV !== "production" || !useDatabase()) throw new EmailConfirmationError("Live recording is not enabled in this environment.", 409);
  const scanned = await scanGivingEmail(input.month);
  const receipt = freshReceipt(input, scanned);
  const matches = await matchScannedGivers(actor, [receipt]);
  const match = matches.status === "ready" ? matches.matches.find(row => row.key === noticeKey(receipt)) : null;
  if (!match) throw new EmailConfirmationError("Giver or ledger verification is unavailable. Try again later.", 503);
  const identity = input.giverId === "non-app" ? null : await resolveReconciliationGiver(actor, input.giverId);
  const draft = confirmedEmailDraft(input, receipt, match, identity);
  return recordConfirmedEmailContribution(actor, receipt, draft);
}
