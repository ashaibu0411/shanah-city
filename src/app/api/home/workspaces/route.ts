import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { getHomeWorkspaces } from "@/lib/home-workspaces-server";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  try {
    const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401, headers });
    return NextResponse.json({ workspaces: await getHomeWorkspaces(user) }, { headers });
  } catch {
    return NextResponse.json({ error: "Workspaces could not be loaded." }, { status: 503, headers });
  }
}
