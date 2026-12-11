import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron-auth";
import { loadUpperRoomControl, saveUpperRoomControl } from "@/lib/upper-room/server";
import { upperRoomArchived } from "@/lib/upper-room/schedule";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = authorizeCronRequest(request);
  if (denied) return denied;
  const now = new Date();
  const control = await loadUpperRoomControl();
  const archived = upperRoomArchived(now, control);
  if (!archived || control.archivedAt) {
    return NextResponse.json({ archived, wrote: false, notifications: 0 });
  }
  try {
    await saveUpperRoomControl({ ...control, archivedAt: now.toISOString() }, "cron");
    return NextResponse.json({ archived: true, wrote: true, notifications: 0 });
  } catch {
    return NextResponse.json({ archived: true, wrote: false, notifications: 0, reason: "control_store_unavailable" });
  }
}
