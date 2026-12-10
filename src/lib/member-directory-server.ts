import { prisma } from "@/lib/db";
import { presentMember, rankMemberMatches } from "@/lib/finance-team/member-search";

const memberSelect = { id: true, name: true, displayName: true, email: true, phone: true, avatarUrl: true } as const;

async function userIdsByPhoneDigits(digits: string) {
  if (digits.length < 1) return [] as string[];
  const prefix = `${digits}%`;
  const contains = digits.length >= 3 ? `%${digits}%` : prefix;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM "User"
    WHERE phone IS NOT NULL
      AND (
        regexp_replace(phone, '[^0-9]', '', 'g') LIKE ${prefix}
        OR regexp_replace(phone, '[^0-9]', '', 'g') LIKE ${contains}
      )
    LIMIT 40
  `;
  return rows.map((row) => row.id);
}

/** Same directory match used by Finance: first character, name, email, and phone. */
export async function searchChurchDirectory(query: string, offset = 0) {
  const q = query.trim().slice(0, 80);
  const start = Number.isInteger(offset) && offset >= 0 && offset <= 72 ? offset : 0;
  if (q.length < 1) return { members: [], hasMore: false };
  const digits = q.replace(/\D/g, "");
  const textWhere = {
    OR: [
      { name: { startsWith: q, mode: "insensitive" as const } },
      { displayName: { startsWith: q, mode: "insensitive" as const } },
      { email: { startsWith: q, mode: "insensitive" as const } },
      { name: { contains: ` ${q}`, mode: "insensitive" as const } },
      { displayName: { contains: ` ${q}`, mode: "insensitive" as const } },
      ...(q.length >= 3 ? [{ email: { contains: q, mode: "insensitive" as const } }, { phone: { contains: q } }] : []),
    ],
  };
  const [named, phoneIds] = await Promise.all([
    prisma.user.findMany({ where: textWhere, select: memberSelect, take: 40 }),
    userIdsByPhoneDigits(digits),
  ]);
  const missing = phoneIds.filter((id) => !named.some((row) => row.id === id));
  const extra = missing.length ? await prisma.user.findMany({ where: { id: { in: missing } }, select: memberSelect }) : [];
  const ranked = rankMemberMatches(q, [...named, ...extra]);
  return { members: ranked.slice(start, start + 8).map(presentMember), hasMore: start + 8 < ranked.length };
}
