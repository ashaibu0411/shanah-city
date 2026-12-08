import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron-auth";
import { sendProcessorReconciliationSummary } from "@/lib/finance-team/processor-weekly-summary";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const error = authorizeCronRequest(request);
  if (error) return error;
  const result = await sendProcessorReconciliationSummary();
  return NextResponse.json(result);
}
