import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron-auth";
import { publishCovenantGroupProgress } from "@/lib/covenant-partners/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const error = authorizeCronRequest(request);
  if (error) return error;
  return NextResponse.json(await publishCovenantGroupProgress(), { headers: { "Cache-Control": "no-store" } });
}
