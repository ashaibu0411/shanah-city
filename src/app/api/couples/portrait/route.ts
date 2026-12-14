import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  deleteCoupleSharedPortrait,
  focusCoupleSharedPortrait,
  getCoupleSharedPortrait,
  saveCoupleSharedPortrait,
} from "@/lib/couple-shared-portrait-server";

async function userFromRequest() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return getUserFromSession(token);
}

export async function GET() {
  const user = await userFromRequest();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    const portrait = await getCoupleSharedPortrait(user);
    if (!portrait) return NextResponse.json({ error: "No photograph yet." }, { status: 404 });
    return new Response(Buffer.from(portrait.dataBase64, "base64"), {
      headers: {
        "Content-Type": portrait.contentType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Portrait-Focal": `${portrait.focalX} ${portrait.focalY}`,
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
      const portrait = await focusCoupleSharedPortrait(user, body.focalX, body.focalY);
      return NextResponse.json({ ok: true, focalX: portrait.focalX, focalY: portrait.focalY });
    }
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
    }
    const portrait = await saveCoupleSharedPortrait(user, file, form.get("focalX"), form.get("focalY"));
    return NextResponse.json({ ok: true, focalX: portrait.focalX, focalY: portrait.focalY });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload failed." },
      { status: 400 },
    );
  }
}
