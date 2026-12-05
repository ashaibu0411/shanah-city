import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { FinanceAuthError, getFinanceActor } from "@/lib/finance-team/access-server";
import { buildReportPdf, buildReportSpreadsheet } from "@/lib/finance-team/exports";
import { periodRange } from "@/lib/finance-team/periods";
import { financePreviewWritesBlocked } from "@/lib/finance-team/preview";
import { contributionReport, FinanceInputError, logExport } from "@/lib/finance-team/workspace-server";

export async function GET(request: Request) {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const actor = await getFinanceActor(user);
  if (!actor) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (financePreviewWritesBlocked()) {
    return NextResponse.json({ error: "Preview deployments cannot export production finance records." }, { status: 403 });
  }
  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "pdf" ? "pdf" : "xlsx";
  const anchor = url.searchParams.get("anchor") || new Date().toISOString().slice(0, 10);
  const period = (url.searchParams.get("period") ?? "week") as "week" | "month" | "quarter" | "year" | "custom";
  const range = periodRange(period, anchor, { start: url.searchParams.get("start") || anchor, end: url.searchParams.get("end") || anchor });
  try {
    const report = await contributionReport(actor, range.start, range.end);
    await logExport(actor, period, format, range.start, range.end);
    if (format === "pdf") {
      const bytes = await buildReportPdf(report);
      return new NextResponse(Buffer.from(bytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="shanah-contributions-${range.start}.pdf"`,
          "Cache-Control": "no-store",
        },
      });
    }
    const xml = buildReportSpreadsheet(report);
    return new NextResponse(xml, {
      headers: {
        "Content-Type": "application/vnd.ms-excel; charset=utf-8",
        "Content-Disposition": `attachment; filename="shanah-contributions-${range.start}.xls"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof FinanceAuthError) return NextResponse.json({ error: error.message }, { status: 403 });
    if (error instanceof FinanceInputError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("[finance-export]", error);
    return NextResponse.json({ error: "Export failed." }, { status: 500 });
  }
}
