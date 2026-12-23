import { NextResponse } from "next/server";
import { applyVisionMeetingRecordingRetention, cleanupExpiredPendingMeetingUploads, cleanupExpiredTranscriptionJobs } from "@/lib/vision-meeting-retention";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: "Cron not configured." }, { status: 503 });
  }
  const auth = request.headers.get("authorization");
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dryRun") !== "0";
  const batchSizeRaw = Number(url.searchParams.get("batch") || 100);
  const batchSize = Number.isFinite(batchSizeRaw) ? batchSizeRaw : 100;
  const report = url.searchParams.get("pendingOnly") === "1"
    ? { ...await cleanupExpiredPendingMeetingUploads({ dryRun, batchSize }), transcriptionJobs: await cleanupExpiredTranscriptionJobs({ dryRun, batchSize }) }
    : await applyVisionMeetingRecordingRetention({ dryRun, batchSize });
  return NextResponse.json(report, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
