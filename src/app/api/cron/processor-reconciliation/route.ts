import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron-auth";
import { recordReconciliationRun, runProcessorReconciliationQueue } from "@/lib/finance-team/processor-auto-server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const error = authorizeCronRequest(request);
  if (error) return error;
  const result = await runProcessorReconciliationQueue();
  await recordReconciliationRun();
  return NextResponse.json(result);
}
