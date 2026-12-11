import { NextResponse } from "next/server";
import { upperRoomPublicState } from "@/lib/upper-room/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const state = await upperRoomPublicState();
  return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
}
