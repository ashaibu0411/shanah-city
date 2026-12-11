import { donorIdentityKey } from "@/lib/finance-team/history";

/** One directory row. Identity is a member id, an email, or a single external gift. Names never merge people. */
export type DonorDirectoryEntry = {
  id: string;
  donorName: string;
  userId: string | null;
  donorEmail: string | null;
  contributionCount: number;
  annualCents: number;
  lastGivenOn: string;
};

export type DonorDirectorySource = {
  id: string;
  donorName: string;
  userId?: string | null;
  donorEmail?: string | null;
  amountCents: number;
  status?: string | null;
  givenOn: string;
};

function isAnonymous(name: string) {
  const value = name.trim().toLowerCase();
  return value === "anonymous" || value === "anonymous donor";
}

/** Stable key. A gift with no member id and no email stays its own row. */
export function donorDirectoryKey(row: Pick<DonorDirectorySource, "id" | "userId" | "donorEmail">) {
  return donorIdentityKey({ userId: row.userId, email: row.donorEmail }) ?? `external:${row.id}`;
}

export function buildDonorDirectory(rows: DonorDirectorySource[], year: string): DonorDirectoryEntry[] {
  const groups = new Map<string, DonorDirectoryEntry & { latestNameOn: string }>();
  for (const row of rows) {
    if (isAnonymous(row.donorName)) continue;
    const key = donorDirectoryKey(row);
    const verified = (row.status ?? "verified") === "verified" && row.amountCents > 0;
    const inYear = row.givenOn.startsWith(year);
    const current = groups.get(key);
    if (!current) {
      groups.set(key, {
        id: key,
        donorName: row.donorName,
        userId: row.userId?.trim() || null,
        donorEmail: row.donorEmail?.trim().toLowerCase() || null,
        contributionCount: verified ? 1 : 0,
        annualCents: verified && inYear ? row.amountCents : 0,
        lastGivenOn: verified ? row.givenOn : "",
        latestNameOn: row.givenOn,
      });
      continue;
    }
    if (row.givenOn >= current.latestNameOn) {
      current.donorName = row.donorName;
      current.latestNameOn = row.givenOn;
    }
    if (!verified) continue;
    current.contributionCount += 1;
    if (inYear) current.annualCents += row.amountCents;
    if (row.givenOn > current.lastGivenOn) current.lastGivenOn = row.givenOn;
  }
  return [...groups.values()]
    .map(({ latestNameOn: _latest, ...entry }) => entry)
    .sort((left, right) => right.annualCents - left.annualCents || left.donorName.localeCompare(right.donorName));
}

export function filterDonorDirectory(entries: DonorDirectoryEntry[], query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return entries;
  return entries.filter((entry) => {
    const haystack = `${entry.donorName} ${entry.donorEmail ?? ""}`.toLowerCase();
    return haystack.includes(needle);
  });
}
