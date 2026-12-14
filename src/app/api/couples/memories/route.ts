import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  attachMemoryMediaForUser,
  createMemoryForUser,
  deleteMemoryForUser,
  exportMemoriesForUser,
  favoriteMemoryForUser,
  listMemoriesForUser,
  setAnniversaryReminderForUser,
  updateMemoryForUser,
} from "@/lib/couple-shared-life-server";

async function currentUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return getUserFromSession(token);
}

export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const url = new URL(request.url);
  try {
    if (url.searchParams.get("export") === "1") {
      return NextResponse.json(await exportMemoriesForUser(user));
    }
    return NextResponse.json(
      await listMemoriesForUser(user, {
        kind: url.searchParams.get("kind") ?? "",
        favorite: url.searchParams.get("favorite") === "1",
        year: url.searchParams.get("year") ?? "",
      }),
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not open memories." },
      { status: 403 },
    );
  }
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action ?? "create");
  try {
    if (action === "create") return NextResponse.json(await createMemoryForUser(user, body), { status: 201 });
    if (action === "update") return NextResponse.json(await updateMemoryForUser(user, String(body.memoryId ?? ""), body));
    if (action === "delete") return NextResponse.json(await deleteMemoryForUser(user, String(body.memoryId ?? "")));
    if (action === "favorite") return NextResponse.json(await favoriteMemoryForUser(user, String(body.memoryId ?? "")));
    if (action === "reminder") {
      return NextResponse.json(await setAnniversaryReminderForUser(user, String(body.memoryId ?? ""), body.enabled === true));
    }
    if (action === "media") {
      return NextResponse.json(
        await attachMemoryMediaForUser(user, String(body.memoryId ?? ""), String(body.contentType ?? ""), String(body.dataBase64 ?? "")),
      );
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save that memory." },
      { status: 400 },
    );
  }
}
