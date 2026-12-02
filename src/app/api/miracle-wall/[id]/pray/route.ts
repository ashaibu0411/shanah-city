import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { isMiracleWallEnabled } from "@/lib/miracle-wall-feature";
import { toggleMiracleWallPraying } from "@/lib/miracle-wall-server";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  if (!isMiracleWallEnabled()) {
    return NextResponse.json({ error: "Miracle Wall is not enabled." }, { status: 404 });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) {
    return NextResponse.json({ error: "Sign in to tap I'm praying." }, { status: 401 });
  }

  const { id } = await params;
  try {
    const result = await toggleMiracleWallPraying(id, user.id);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update prayer.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}