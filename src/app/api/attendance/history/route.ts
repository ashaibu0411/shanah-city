import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { memberAttendanceHistory } from "@/lib/attendance-admin-server";
import { AttendanceAuthError } from "@/lib/attendance-access-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    const history = await memberAttendanceHistory(null, user.id, true);
    return NextResponse.json(history, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof AttendanceAuthError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Attendance history is unavailable." }, { status: 503 });
  }
}
