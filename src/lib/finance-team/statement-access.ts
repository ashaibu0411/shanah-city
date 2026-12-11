export class StatementAccessError extends Error {
  constructor() {
    super("You can only download your own contribution statement.");
  }
}

export const STATEMENT_APPROVAL_SENDS = false;

type SessionMember = { id: string; email?: string | null; name?: string | null };

/** A member statement always belongs to the signed-in person. Extra ids in the URL are rejected. */
export function assertOwnStatementRequest(session: SessionMember, url: URL) {
  const email = session.email?.trim().toLowerCase() || "";
  const name = session.name?.trim().toLowerCase() || "";
  for (const key of ["userId", "memberId", "donorId", "member"]) {
    const value = url.searchParams.get(key)?.trim();
    if (value && value !== session.id) throw new StatementAccessError();
  }
  const requestedEmail = url.searchParams.get("email")?.trim().toLowerCase();
  if (requestedEmail && requestedEmail !== email) throw new StatementAccessError();
  const donorKey = url.searchParams.get("donorKey")?.trim().toLowerCase();
  if (donorKey) {
    const ownMember = `member:${session.id}`.toLowerCase();
    const ownEmail = email ? `email:${email}` : "";
    if (donorKey !== ownMember && donorKey !== ownEmail) throw new StatementAccessError();
  }
  const requestedName = (url.searchParams.get("name") || url.searchParams.get("donorName") || "").trim().toLowerCase();
  if (requestedName && requestedName !== name) throw new StatementAccessError();
}
