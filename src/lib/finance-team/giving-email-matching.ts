import type { PaymentNotice } from "./giving-email";

/** Read-only matching. A name match is a suggestion, never proof of identity or settlement. */
export type DirectoryMember = { id: string; name: string; displayName?: string | null; email?: string | null; phone?: string | null };
export type DirectoryGuest = { id: string; donorName: string; donorEmail?: string | null; donorPhone?: string | null };
type Identity = { id: string; kind: "member" | "guest"; name: string; names: string[]; email: string | null; phone: string | null };
export type GiverOption = { id: string; kind: "member" | "guest"; name: string; contactHint: string };
export type LedgerClue = { method: string; reference: string | null; amountCents: number; givenOn: string; donorName: string; userId: string | null };
export type DuplicatePreview = { status: "reference_found" | "possible_existing" | "no_reference_match"; count: number };
export type GiverMatch = { key: string; status: "likely" | "review" | "unmatched"; suggestions: GiverOption[]; more: boolean; duplicate: DuplicatePreview };
export type MatchingPreview = { status: "ready"; matches: GiverMatch[] } | { status: "permission_required" | "unavailable"; matches: [] };
export const MAX_GIVER_OPTIONS = 8;

export function normalizeGiverName(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase("en-US").replace(/[‘’]/g, "'").replace(/[‐‑‒–—]/g, "-").trim().replace(/\s+/g, " ");
}
function looseName(value: string) {
  return normalizeGiverName(value).normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").replace(/['.-]/g, " ").replace(/\s+/g, " ").trim();
}
function tokens(value: string) { return looseName(value).split(" ").filter(Boolean); }
function usefulName(value: string) {
  const normalized = normalizeGiverName(value);
  return normalized.length > 1 && !/^(anonymous(?: donor)?|unknown(?: donor)?|guest(?: donor)?|not provided|n\/a)$/i.test(normalized);
}
function fullName(value: string) { return normalizeGiverName(value).split(" ").filter(part => new RegExp("\\p{L}", "u").test(part)).length >= 2; }
function emailValue(value?: string | null) { return value?.trim().toLowerCase() || null; }
function phoneValue(value?: string | null) { return value?.replace(/\D/g, "") || null; }

/** Repeated prior guest entries may share email AND name. Never collapse unrelated people just by name. */
export function buildGiverIdentities(members: DirectoryMember[], guests: DirectoryGuest[]): Identity[] {
  const identities: Identity[] = [];
  const seenMembers = new Set<string>();
  for (const row of members) {
    if (!row.id || seenMembers.has(row.id) || !usefulName(row.name)) continue;
    seenMembers.add(row.id);
    identities.push({ id: "member:" + row.id, kind: "member", name: row.name.trim(), names: [row.name, row.displayName ?? ""].filter(usefulName), email: emailValue(row.email), phone: phoneValue(row.phone) });
  }
  const seenGuests = new Set<string>();
  for (const row of guests) {
    if (!row.id || !usefulName(row.donorName)) continue;
    const email = emailValue(row.donorEmail);
    // Keep guest and member identities separate, including guests sharing a member's email.
    const key = email ? JSON.stringify([normalizeGiverName(row.donorName), email, phoneValue(row.donorPhone)]) : row.id;
    if (seenGuests.has(key)) continue;
    seenGuests.add(key);
    identities.push({ id: "guest:" + row.id, kind: "guest", name: row.donorName.trim(), names: [row.donorName], email, phone: phoneValue(row.donorPhone) });
  }
  return identities.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

function option(identity: Identity): GiverOption {
  const email = identity.email;
  const at = email?.lastIndexOf("@") ?? -1;
  const maskedEmail = email && at > 0 ? email.slice(0, 1) + "•••@" + email.slice(at + 1) : null;
  const maskedPhone = identity.phone && identity.phone.length >= 7 ? "Phone ending " + identity.phone.slice(-4) : null;
  return { id: identity.id, kind: identity.kind, name: identity.name, contactHint: [maskedEmail, maskedPhone].filter(Boolean).join(" / ") || "No contact detail on file" };
}

/** Exact full name may be likely; accents, punctuation, reordered names and middle names always need review. */
export function giverNameRank(payer: string, candidate: string): number | null {
  if (!usefulName(payer) || !usefulName(candidate)) return null;
  if (normalizeGiverName(payer) === normalizeGiverName(candidate)) return 0;
  if (!fullName(payer) || !fullName(candidate)) return null;
  const a = tokens(payer), b = tokens(candidate);
  if (a.length < 2 || b.length < 2) return null;
  if (looseName(payer) === looseName(candidate)) return 1;
  if ([...a].sort().join(" ") === [...b].sort().join(" ")) return 1;
  if (a[0] === b[0] && a.at(-1) === b.at(-1)) return 1;
  return null;
}
function matchNames(payer: string, identities: Identity[]) {
  const ranked = identities.flatMap(identity => {
    const ranks = identity.names.map(name => giverNameRank(payer, name)).filter((rank): rank is number => rank !== null);
    return ranks.length ? [{ identity, rank: Math.min(...ranks) }] : [];
  }).sort((a, b) => a.rank - b.rank || a.identity.name.localeCompare(b.identity.name) || a.identity.id.localeCompare(b.identity.id));
  const likely = ranked.length === 1 && ranked[0].rank === 0 && ranked[0].identity.kind === "member" && fullName(payer) && normalizeGiverName(payer) === normalizeGiverName(ranked[0].identity.name);
  return {
    status: (likely ? "likely" : ranked.length ? "review" : "unmatched") as GiverMatch["status"],
    suggestions: ranked.slice(0, MAX_GIVER_OPTIONS).map(row => option(row.identity)), more: ranked.length > MAX_GIVER_OPTIONS,
  };
}
export function validGiverSearch(query: unknown): query is string {
  return typeof query === "string" && query.trim().length >= 3 && query.length <= 80 && !/[\x00-\x1f\x7f]/.test(query) && new RegExp("[\\p{L}\\p{N}]{2}", "u").test(query.trim());
}
export function searchGiverIdentities(identities: Identity[], query: string) {
  if (!validGiverSearch(query)) return { options: [], more: false };
  const needle = looseName(query), raw = query.trim().toLowerCase(), digits = phoneValue(query);
  const matches = identities.flatMap(identity => {
    const nameMatch = identity.names.some(name => looseName(name).includes(needle));
    const matchesEmail = identity.email?.includes(raw);
    const matchesPhone = Boolean(digits && digits.length >= 4 && /^[+\d() .-]+$/.test(query.trim()) && identity.phone?.includes(digits));
    if (!nameMatch && !matchesEmail && !matchesPhone) return [];
    const exact = identity.names.some(name => normalizeGiverName(name) === normalizeGiverName(query)) || identity.email === raw || (matchesPhone && identity.phone === digits);
    return [{ identity, rank: exact ? 0 : 1 }];
  }).sort((a,b) => a.rank - b.rank || a.identity.name.localeCompare(b.identity.name) || a.identity.id.localeCompare(b.identity.id));
  return { options: matches.slice(0, MAX_GIVER_OPTIONS).map(row => option(row.identity)), more: matches.length > MAX_GIVER_OPTIONS };
}

export function noticeKey(notice: PaymentNotice) { return notice.method + ":" + notice.reference; }
export function normalizePaymentMethod(value: string) { return value.toLowerCase().replace(/[\s_-]/g, ""); }
export function normalizePaymentReference(value: string | null) { return (value ?? "").trim().replace(/^#\s*/, "").toUpperCase(); }
export function nearbyNoticeDays(day: string) {
  const date = new Date(day + "T12:00:00Z");
  if (!Number.isFinite(date.getTime())) return [day];
  return [-1, 0, 1].map(offset => new Date(date.getTime() + offset * 86_400_000).toISOString().slice(0, 10));
}
function duplicateClues(notice: PaymentNotice, ledger: LedgerClue[], suggestions: GiverOption[]): DuplicatePreview {
  const sameMethod = ledger.filter(row => normalizePaymentMethod(row.method) === notice.method);
  const sameRef = sameMethod.filter(row => normalizePaymentReference(row.reference) === notice.reference.toUpperCase());
  if (sameRef.length) return { status: "reference_found", count: sameRef.length };
  const days = nearbyNoticeDays(notice.noticeDate);
  const possible = sameMethod.filter(row => row.amountCents === notice.amountCents && days.includes(row.givenOn) &&
    (giverNameRank(notice.donorName, row.donorName) !== null || (row.userId && suggestions.some(s => s.id === "member:" + row.userId))));
  return possible.length ? { status: "possible_existing", count: possible.length } : { status: "no_reference_match", count: 0 };
}
export function previewGiverMatches(notices: PaymentNotice[], identities: Identity[], ledger: LedgerClue[]): MatchingPreview {
  return { status: "ready", matches: notices.map(notice => {
    const matched = matchNames(notice.donorName, identities);
    return { key: noticeKey(notice), ...matched, duplicate: duplicateClues(notice, ledger, matched.suggestions) };
  }) };
}
