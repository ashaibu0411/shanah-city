export type RecentDonorRow = {
  id: string;
  donorName: string;
  userId?: string | null;
  donorEmail?: string | null;
  donorKey?: string | null;
  givenOn?: string;
  occurredAt?: string;
  status?: string | null;
};

export function isAnonymousDonor(name: string) {
  const value = name.trim().toLowerCase();
  return value === "anonymous" || value === "anonymous donor";
}

export function recentDonorIdentity(row: Pick<RecentDonorRow, "id" | "userId" | "donorEmail" | "donorKey">) {
  if (row.donorKey) return row.donorKey;
  if (row.userId) return `member:${row.userId}`;
  const email = row.donorEmail?.trim().toLowerCase();
  if (email) return `email:${email}`;
  return `gift:${row.id}`;
}

export function uniqueRecentDonors<T extends RecentDonorRow>(rows: T[]) {
  const verified = rows.filter((row) => (row.status ?? "verified") === "verified" && !isAnonymousDonor(row.donorName));
  const sorted = [...verified].sort((left, right) => {
    const day = (right.givenOn || "").localeCompare(left.givenOn || "");
    if (day) return day;
    return (right.occurredAt || "").localeCompare(left.occurredAt || "");
  });
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const row of sorted) {
    const key = recentDonorIdentity(row);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(row);
  }
  return unique;
}

export function recentDonorLabel(name: string, visibleNames: string[]) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] || name;
  const sharesFirst = visibleNames.filter((entry) => entry.trim().split(/\s+/)[0] === first).length > 1;
  if (!sharesFirst) return first;
  const initial = parts.slice(1).map((part) => part[0]).join("");
  return initial ? `${first} ${initial}` : name;
}
