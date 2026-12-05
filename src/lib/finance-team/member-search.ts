export type MemberSearchRow = {
  id: string;
  name: string;
  displayName?: string | null;
  email?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
};

export type FinanceMemberMatch = {
  id: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
};

export function splitPersonName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? null,
    lastName: parts.length > 1 ? parts.slice(1).join(" ") : null,
  };
}

export function presentMember(row: MemberSearchRow): FinanceMemberMatch {
  const name = (row.displayName || row.name || "").trim();
  const { firstName, lastName } = splitPersonName(name);
  return {
    id: row.id,
    name,
    firstName,
    lastName,
    email: row.email?.trim() || null,
    phone: row.phone?.trim() || null,
    avatarUrl: row.avatarUrl?.trim() || null,
  };
}

function digits(value: string) {
  return value.replace(/\D/g, "");
}

export function memberSearchRank(query: string, row: MemberSearchRow) {
  const q = query.trim().toLowerCase();
  const qDigits = digits(q);
  const name = (row.displayName || row.name || "").trim().toLowerCase();
  const email = (row.email || "").trim().toLowerCase();
  const phone = digits(row.phone || "");
  if (!q) return 4;
  if (name === q || email === q || (qDigits.length >= 3 && phone === qDigits)) return 0;
  if (name.startsWith(q) || email.startsWith(q) || (qDigits.length >= 3 && phone.startsWith(qDigits))) return 1;
  if (name.split(/\s+/).some((part) => part.startsWith(q))) return 2;
  return 3;
}

export function rankMemberMatches(query: string, rows: MemberSearchRow[]) {
  return [...rows].sort((left, right) => {
    const rank = memberSearchRank(query, left) - memberSearchRank(query, right);
    if (rank !== 0) return rank;
    return (left.displayName || left.name).localeCompare(right.displayName || right.name);
  });
}
