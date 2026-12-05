import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron-auth";
import { processCovenantReminders } from "@/lib/covenant-partners/server";

export async function GET(request: Request) {
  const error = authorizeCronRequest(request);
  if (error) return error;
  return NextResponse.json(await processCovenantReminders());
}
