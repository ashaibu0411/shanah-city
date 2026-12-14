import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { listLoveStudioForEditor, updateLoveStudioTemplate } from "@/lib/couple-love-studio-server";

async function currentUser() {
  const cookieStore = await cookies();
  return getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function GET() {
  try {
    return NextResponse.json(await listLoveStudioForEditor(await currentUser()));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not open Love Studio.";
    return NextResponse.json({ error: message }, { status: message.includes("editors") ? 403 : 400 });
  }
}

export async function POST(request: Request) {
  const body = (await request.json()) as Record<string, unknown>;
  try {
    return NextResponse.json(await updateLoveStudioTemplate(await currentUser(), String(body.slug ?? ""), body));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the card.";
    return NextResponse.json({ error: message }, { status: message.includes("editors") ? 403 : 400 });
  }
}
