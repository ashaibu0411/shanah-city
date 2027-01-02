import { prisma } from "@/lib/db";
import { actorAllows, assertFinanceAction, type FinanceActor } from "@/lib/finance-team/access-server";
import { useDatabase } from "@/lib/use-database";
import type { PaymentNotice } from "./giving-email";
import { buildGiverIdentities, nearbyNoticeDays, previewGiverMatches, searchGiverIdentities, validGiverSearch, type MatchingPreview, type LedgerClue } from "./giving-email-matching";

/** No new access grants: the existing Finance read privilege is required in addition to reconciliation. */
export function canPreviewGiverMatches(actor: FinanceActor) {
  return actorAllows(actor, "reconcile_view") && actorAllows(actor, "reconcile_preview") && actorAllows(actor, "read");
}
function assertMatchAccess(actor: FinanceActor) {
  assertFinanceAction(actor, "reconcile_view");
  assertFinanceAction(actor, "reconcile_preview");
  assertFinanceAction(actor, "read");
}
const DIRECTORY_LIMIT = 5000;
const LEDGER_LIMIT = 5000;
const METHODS = ["zelle", "cashapp", "cash app", "cash_app", "cash-app"];
function matchingDatabaseAvailable() {
  return useDatabase() || (process.env.MARRIAGE_E2E_ISOLATED === "1" && process.env.NODE_ENV !== "production" && process.env.VERCEL_ENV !== "production" && !process.env.DATABASE_URL?.trim());
}
function bounded<T>(rows: T[], limit: number) {
  if (rows.length > limit) throw new Error("Giver preview exceeds safe query limits");
  return rows;
}
/** Identity columns only; do not read profiles, family details, giving totals, or raw payment email. */
async function loadDirectory() {
  if (!matchingDatabaseAvailable()) throw new Error("Matching directory unavailable");
  const [members, guests, legacyGuests] = await Promise.all([
    prisma.user.findMany({ select: { id: true, name: true, displayName: true, email: true, phone: true }, orderBy: { id: "asc" }, take: DIRECTORY_LIMIT + 1 }),
    prisma.financeContribution.findMany({
      where: { donorKind: "non_app", status: "verified", amountCents: { gt: 0 } },
      select: { id: true, donorName: true, donorEmail: true, donorPhone: true },
      orderBy: { id: "asc" }, take: DIRECTORY_LIMIT + 1,
    }),
    prisma.givingRecord.findMany({
      where: { userId: null, amount: { gt: 0 } },
      select: { id: true, donorName: true, donorEmail: true },
      orderBy: { id: "asc" }, take: DIRECTORY_LIMIT + 1,
    }),
  ]);
  // Linked giving records are copies of Finance contributions, not separate donor identities.
  const checkedLegacy = bounded(legacyGuests, DIRECTORY_LIMIT);
  const linked = await linkedLegacyIds(checkedLegacy.map(row => row.id));
  return buildGiverIdentities(bounded(members, DIRECTORY_LIMIT), [...bounded(guests, DIRECTORY_LIMIT), ...checkedLegacy.filter(row => !linked.has(row.id)).map(row => ({ ...row, id: "legacy:" + row.id }))]);
}
async function linkedLegacyIds(ids: string[]) {
  if (!ids.length) return new Set<string | null>();
  const links = await prisma.financeContributionAllocation.findMany({
    where: { givingRecordId: { in: ids } },
    select: { givingRecordId: true }, take: LEDGER_LIMIT + 1,
  });
  return new Set(bounded(links, LEDGER_LIMIT).map(row => row.givingRecordId));
}
/** Compare provider/reference across all dates and amount/date/name clues in both ledgers.
 * Missing legacy references mean a no-reference-match result does not prove a payment is new. */
async function loadLedgerClues(notices: PaymentNotice[]): Promise<LedgerClue[]> {
  if (!notices.length) return [];
  const refs = [...new Set(notices.flatMap(n => [n.reference, "#" + n.reference, "# " + n.reference]))];
  const amounts = [...new Set(notices.map(n => n.amountCents))];
  const days = [...new Set(notices.flatMap(n => nearbyNoticeDays(n.noticeDate)))];
  const method = { in: METHODS, mode: "insensitive" as const };
  const [rows, legacy] = await Promise.all([
    prisma.financeContribution.findMany({
      where: { method, OR: [{ reference: { in: refs, mode: "insensitive" } }, { givenOn: { in: days }, amountCents: { in: amounts } }] },
      select: { method: true, reference: true, amountCents: true, givenOn: true, donorName: true, userId: true },
      take: LEDGER_LIMIT + 1,
    }),
    prisma.givingRecord.findMany({
      where: { method, givenOn: { in: days }, OR: [{ amountCents: { in: amounts } }, { amount: { in: amounts.map(cents => cents / 100) } }] },
      select: { id: true, method: true, amount: true, amountCents: true, givenOn: true, donorName: true, userId: true },
      take: LEDGER_LIMIT + 1,
    }),
  ]);
  // Linked legacy rows represent the same ledger contribution. Exclude them from clue counts.
  const checkedLegacy = bounded(legacy, LEDGER_LIMIT);
  const linked = await linkedLegacyIds(checkedLegacy.map(row => row.id));
  return [...bounded(rows, LEDGER_LIMIT), ...checkedLegacy.filter(row => !linked.has(row.id)).map(row => ({
    method: row.method, reference: null, amountCents: row.amountCents ?? Math.round(row.amount * 100),
    givenOn: row.givenOn, donorName: row.donorName, userId: row.userId,
  }))];
}
export async function matchScannedGivers(actor: FinanceActor, notices: PaymentNotice[]): Promise<MatchingPreview> {
  if (!canPreviewGiverMatches(actor)) return { status: "permission_required", matches: [] };
  if (!notices.length) return { status: "ready", matches: [] };
  try {
    const [identities, ledger] = await Promise.all([loadDirectory(), loadLedgerClues(notices)]);
    return previewGiverMatches(notices, identities, ledger);
  } catch {
    // Fail closed and preserve the Phase 1 scan; no raw provider or database data in error responses.
    return { status: "unavailable", matches: [] };
  }
}
export async function searchReconciliationGivers(actor: FinanceActor, query: unknown) {
  assertMatchAccess(actor);
  if (!validGiverSearch(query)) return null;
  return searchGiverIdentities(await loadDirectory(), query);
}

/** Only the confirmation server uses the selected identity; never serialize contacts to the browser. */
export async function resolveReconciliationGiver(actor: FinanceActor, id: string) {
  assertMatchAccess(actor);
  return (await loadDirectory()).find(row => row.id === id) ?? null;
}
