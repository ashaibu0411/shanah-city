import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { shortcutPath } from "@/lib/home-shortcuts";
import { changeHomeShortcut, getHomeShortcutView, resolveHomeShortcut } from "@/lib/home-shortcuts-server";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };
function reply(data: unknown, status = 200) { return NextResponse.json(data, { status, headers }); }
async function currentUser() { return getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value); }

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return reply({ error: "Sign in to view shortcuts." }, 401);
    return reply(await getHomeShortcutView(user));
  } catch {
    return reply({ error: "Your shortcuts could not be loaded. Please try again." }, 503);
  }
}

export async function POST(request: Request) {
  try {
    const user = await currentUser();
    if (!user) return reply({ error: "Sign in to manage shortcuts." }, 401);
    if (!request.headers.get("content-type")?.includes("application/json")) return reply({ error: "Invalid shortcut request." }, 415);
    const origin = request.headers.get("origin");
    // Next may normalize the request URL hostname (for example localhost rather
    // than 127.0.0.1 in isolated QA). The HTTP Host is the authority the browser
    // actually requested; keep the protocol and port exact and reject foreign origins.
    const requestUrl = new URL(request.url);
    const host = request.headers.get("host");
    const expectedOrigin = host ? `${requestUrl.protocol}//${host}` : requestUrl.origin;
    if (origin && origin !== expectedOrigin) {
      return reply({ error: "Invalid request origin." }, 403);
    }
    const body = await request.json().catch(() => null);
    const path = shortcutPath(body?.path);
    const action = body?.action;
    if (!path || (action !== "pin" && action !== "unpin" && action !== "visit")) return reply({ error: "Invalid shortcut." }, 400);
    const item = await resolveHomeShortcut(user, path);
    if (!item && action !== "unpin") return reply({ error: "This shortcut is no longer available to your account." }, 403);
    if (action === "visit" && !item?.trackable) return reply({ error: "Visit history is not collected for this workspace." }, 403);
    await changeHomeShortcut(user.id, path, action);
    if (action === "visit") return new NextResponse(null, { status: 204, headers });
    return reply(await getHomeShortcutView(user));
  } catch {
    return reply({ error: "Could not update shortcuts. Try again." }, 503);
  }
}
