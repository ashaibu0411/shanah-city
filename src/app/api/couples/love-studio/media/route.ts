import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { readLoveStudioMedia } from "@/lib/couple-love-studio-server";

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const user = await getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id") ?? "";
  try {
    const media = await readLoveStudioMedia(user, id);
    const bytes = Buffer.from(media.dataBase64, "base64");
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": media.contentType,
        "Cache-Control": "private, no-store",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "That file is not available.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
