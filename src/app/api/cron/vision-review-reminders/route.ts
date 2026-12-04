import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron-auth";
import { processVisionReviewReminders } from "@/lib/vision-review-notifications-server";

export async function GET(request: Request) {
  const error = authorizeCronRequest(request);
  if (error) return error;
  return NextResponse.json(await processVisionReviewReminders());
}
