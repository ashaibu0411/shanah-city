import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  deleteLoveStudioDraft,
  favoriteLoveStudioTemplate,
  listLoveStudioForMember,
  removeUnsentLoveStudioMedia,
  saveLoveStudioDraft,
  saveLoveStudioMedia,
  sendLoveStudioCard,
} from "@/lib/couple-love-studio-server";

async function currentUser() {
  const cookieStore = await cookies();
  return getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    return NextResponse.json(await listLoveStudioForMember(user));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not open Love Studio.";
    return NextResponse.json({ error: message }, { status: 403 });
  }
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  try {
    if (body.action === "draft") return NextResponse.json(await saveLoveStudioDraft(user, body));
    if (body.action === "delete-draft") return NextResponse.json(await deleteLoveStudioDraft(user, String(body.draftId ?? "")));
    if (body.action === "favorite") return NextResponse.json(await favoriteLoveStudioTemplate(user, String(body.templateSlug ?? "")));
    if (body.action === "media") {
      return NextResponse.json(await saveLoveStudioMedia(user, {
        kind: String(body.kind ?? ""),
        contentType: String(body.contentType ?? ""),
        dataBase64: String(body.dataBase64 ?? ""),
        durationMs: Number(body.durationMs ?? 0),
      }));
    }
    if (body.action === "remove-media") return NextResponse.json(await removeUnsentLoveStudioMedia(user, String(body.mediaId ?? "")));
    if (body.action === "send") return NextResponse.json(await sendLoveStudioCard(user, body));
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
