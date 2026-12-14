import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { getIntimacyCorner, setIntimacyConsent } from "@/lib/couple-intimacy-server";

async function actor() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return getUserFromSession(token);
}

export async function GET() {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    return NextResponse.json(await getIntimacyCorner(user));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not open Intimacy Corner." },
      { status: 403 },
    );
  }
}

export async function POST(request: Request) {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  try {
    return NextResponse.json(await setIntimacyConsent(user, String(body.status ?? ""), body.adultConfirmed === true));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save your choice." },
      { status: 400 },
    );
  }
}
