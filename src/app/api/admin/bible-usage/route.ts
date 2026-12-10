import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { bibleApiUsageReport } from "@/lib/bible/api-bible-server";

export async function GET() {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user || !(await isSeniorPastorUser(user.id))) {
    return NextResponse.json({ error: "Senior Pastor access required." }, { status: 403 });
  }
  return NextResponse.json(await bibleApiUsageReport(), { headers: { "Cache-Control": "private, no-store" } });
}
