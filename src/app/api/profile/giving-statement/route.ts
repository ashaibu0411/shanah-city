import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { buildStatementPdf } from "@/lib/finance-team/exports";
import { statementRange, type StatementPeriodKind } from "@/lib/finance-team/statements";
import { assertOwnStatementRequest, StatementAccessError } from "@/lib/finance-team/statement-access";
import { memberStatementForUser } from "@/lib/finance-team/workspace-server";

export const runtime = "nodejs";

const KINDS = new Set<StatementPeriodKind>(["month", "quarter", "year", "custom", "lifetime"]);

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const user = await getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const url = new URL(request.url);
  try {
    assertOwnStatementRequest(user, url);
  } catch (error) {
    if (error instanceof StatementAccessError) return NextResponse.json({ error: error.message }, { status: 403 });
    throw error;
  }
  const requested = url.searchParams.get("kind") ?? "year";
  const kind: StatementPeriodKind = KINDS.has(requested as StatementPeriodKind) ? requested as StatementPeriodKind : "year";
  const range = statementRange(kind, undefined, {
    start: url.searchParams.get("start") || "",
    end: url.searchParams.get("end") || "",
  });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(range.start) || !/^\d{4}-\d{2}-\d{2}$/.test(range.end) || range.start > range.end) {
    return NextResponse.json({ error: "Choose a valid date range." }, { status: 400 });
  }

  const statement = await memberStatementForUser(
    { id: user.id, name: user.name, email: user.email },
    range,
  );
  const bytes = await buildStatementPdf({
    ...statement,
    generatedOn: new Date().toISOString().slice(0, 10),
    format: url.searchParams.get("layout") === "summary" ? "summary" : "detail",
  });
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="shanah-giving-${range.start}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
