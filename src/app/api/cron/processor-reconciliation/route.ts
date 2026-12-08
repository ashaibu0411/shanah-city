import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron-auth";
import { runProcessorReconciliationQueue } from "@/lib/finance-team/processor-auto-server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const error = authorizeCronRequest(request);
  if (error) return error;
  const result = await runProcessorReconciliationQueue();
  return NextResponse.json(result);
}
