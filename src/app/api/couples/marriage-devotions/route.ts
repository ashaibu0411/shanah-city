import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { listMarriageLibrary, markMarriageLibraryRead, openMarriageLibraryItem } from "@/lib/couple-marriage-library-server";

async function actor() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return getUserFromSession(token);
}

export async function GET(request: Request) {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  try {
    if (id) return NextResponse.json(await openMarriageLibraryItem(user, id));
    return NextResponse.json(await listMarriageLibrary(user));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not open the marriage library." },
      { status: 403 },
    );
  }
}

export async function POST(request: Request) {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  try {
    return NextResponse.json(await markMarriageLibraryRead(user, String(body.contentId ?? "")));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save your reading." },
      { status: 400 },
    );
  }
}
