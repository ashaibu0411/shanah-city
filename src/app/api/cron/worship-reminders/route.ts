import { NextResponse } from "next/server";
import { processChoirPreparationReminders } from "@/lib/choir-preparation-notify-server";
import { processWorshipRehearsalReminders, processWorshipUploadDutyReminders } from "@/lib/worship-notify-server";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: "Cron not configured." }, { status: 503 });
  }

  const auth = request.headers.get("authorization");
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const [rehearsal, uploadDuty, preparation] = await Promise.all([
    processWorshipRehearsalReminders(),
    processWorshipUploadDutyReminders(),
    processChoirPreparationReminders(),
  ]);
  return NextResponse.json({ ...rehearsal, ...uploadDuty, preparation });
}
