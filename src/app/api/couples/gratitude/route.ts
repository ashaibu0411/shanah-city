import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  createGratitudeForUser,
  deleteGratitudeForUser,
  listGratitudeForUser,
  updateGratitudeForUser,
} from "@/lib/couple-shared-life-server";

async function currentUser() {
  const cookieStore = await cookies();
  return getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    return NextResponse.json(await listGratitudeForUser(user));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not open gratitude." }, { status: 403 });
  }
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  try {
    if (body.action === "delete") return NextResponse.json(await deleteGratitudeForUser(user, String(body.entryId ?? "")));
    if (body.action === "update") return NextResponse.json(await updateGratitudeForUser(user, String(body.entryId ?? ""), body));
    return NextResponse.json(await createGratitudeForUser(user, body), { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save." }, { status: 400 });
  }
}
