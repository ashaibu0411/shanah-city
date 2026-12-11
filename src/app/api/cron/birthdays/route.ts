import { NextResponse } from "next/server";
import { publishBirthdayRun } from "@/lib/birthday-server";
import { authorizeCronRequest } from "@/lib/cron-auth";

export const runtime = "nodejs";

async function handle(request: Request) {
  const authError = authorizeCronRequest(request);
  if (authError) return authError;
  const result = await publishBirthdayRun({ actorId: "cron", mode: "automatic" });
  return NextResponse.json(result);
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
