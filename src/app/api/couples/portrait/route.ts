import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  deleteCoupleSharedPortrait,
  focusCoupleSharedPortrait,
  getCoupleSharedPortrait,
  portraitFrame,
  saveCoupleSharedPortrait,
} from "@/lib/couple-shared-portrait-server";

export const dynamic = "force-dynamic";

async function userFromRequest() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return getUserFromSession(token);
}

export async function GET(request: Request) {
  const user = await userFromRequest();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    const portrait = await getCoupleSharedPortrait(user);
    if (!portrait) return NextResponse.json({ error: "No photograph yet." }, { status: 404 });
    const frame = portraitFrame(portrait);
    const url = new URL(request.url);
    if (url.searchParams.get("meta") === "1") {
      return NextResponse.json(frame, { headers: { "Cache-Control": "private, no-store" } });
    }
    return new Response(Buffer.from(portrait.dataBase64, "base64"), {
      headers: {
        "Content-Type": portrait.contentType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Not allowed." },
      { status: 403 },
    );
  }
}

export async function POST(request: Request) {
  const user = await userFromRequest();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = (await request.json()) as Record<string, unknown>;
      if (body.action === "delete") {
        await deleteCoupleSharedPortrait(user);
        return NextResponse.json({ ok: true });
      }
      const portrait = await focusCoupleSharedPortrait(user, body.focalX, body.focalY, body.zoom, body.displayMode);
      return NextResponse.json({ ok: true, ...portraitFrame(portrait) });
    }
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
    }
    const portrait = await saveCoupleSharedPortrait(user, file, 50, 50, "fit", 1);
    return NextResponse.json({ ok: true, ...portraitFrame(portrait) });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload failed." },
      { status: 400 },
    );
  }
}
