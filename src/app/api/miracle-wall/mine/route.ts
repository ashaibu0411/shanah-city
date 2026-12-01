import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { isMiracleWallEnabled } from "@/lib/miracle-wall-feature";
import { listMyMiracleWallRequests, updateMiracleWallAnswered } from "@/lib/miracle-wall-server";

export async function GET() {
  if (!isMiracleWallEnabled()) {
    return NextResponse.json({ error: "Miracle Wall is not enabled." }, { status: 404 });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const requests = await listMyMiracleWallRequests(user.id);
  return NextResponse.json({ requests });
}

export async function PATCH(request: Request) {
  if (!isMiracleWallEnabled()) {
    return NextResponse.json({ error: "Miracle Wall is not enabled." }, { status: 404 });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const id = String(body.id ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "Request id required." }, { status: 400 });
  }

  try {
    const record = await updateMiracleWallAnswered(id, {
      isAnswered: body.isAnswered === true,
      answeredNote: body.answeredNote !== undefined ? String(body.answeredNote) : undefined,
      testimony:
        body.testimony !== undefined ? String(body.testimony).trim() || null : undefined,
      actorUserId: user.id,
    });
    if (!record) {
      return NextResponse.json({ error: "Request not found." }, { status: 404 });
    }
    return NextResponse.json({ request: record });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update request.";
    return NextResponse.json({ error: message }, { status: 403 });
  }
}