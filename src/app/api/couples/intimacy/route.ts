import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { getIntimacyCorner, setIntimacyConsent } from "@/lib/couple-intimacy-server";

function forMember(corner: Awaited<ReturnType<typeof getIntimacyCorner>>) {
  return {
    enabled: corner.enabled,
    open: corner.open,
    mine: corner.mine,
    availableToBoth: corner.enabled && corner.open && corner.mine === "opted-in" && corner.partner === "opted-in",
    message: "Closer Together is under review. Your choice stays on your account.",
  };
}

async function actor() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return getUserFromSession(token);
}

export async function GET() {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    return NextResponse.json(forMember(await getIntimacyCorner(user)));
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
    return NextResponse.json(forMember(await setIntimacyConsent(user, String(body.status ?? ""), body.adultConfirmed === true)));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save your choice." },
      { status: 400 },
    );
  }
}
