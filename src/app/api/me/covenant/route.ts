import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { CovenantInputError, memberCovenant, updateOwnCovenant } from "@/lib/covenant-partners/server";

async function userFromRequest() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) return { error: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  return { user };
}

export async function GET() {
  const auth = await userFromRequest();
  if (auth.error) return auth.error;
  try {
    const partnership = await memberCovenant(auth.user.id);
    if (!partnership) return NextResponse.json({ error: "No covenant partnership." }, { status: 404 });
    return NextResponse.json({ partnership }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[covenant-me]", error);
    return NextResponse.json({ error: "Covenant request failed." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await userFromRequest();
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  try {
    await updateOwnCovenant(auth.user.id, body);
    return NextResponse.json({ partnership: await memberCovenant(auth.user.id) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof CovenantInputError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("[covenant-me]", error);
    return NextResponse.json({ error: "Covenant request failed." }, { status: 500 });
  }
}
