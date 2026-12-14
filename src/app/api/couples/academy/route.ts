import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  completeAcademyLesson,
  inviteAcademyPartner,
  listAcademyForMember,
  openAcademyCourse,
  openAcademyLesson,
  saveAcademyAssignment,
  saveAcademyReflection,
  setAcademySaved,
} from "@/lib/couple-academy-server";

async function currentUser() {
  const cookieStore = await cookies();
  return getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const url = new URL(request.url);
  const course = url.searchParams.get("course") ?? "";
  const lesson = url.searchParams.get("lesson") ?? "";
  try {
    if (course && lesson) return NextResponse.json(await openAcademyLesson(user, course, lesson));
    if (course) return NextResponse.json(await openAcademyCourse(user, course));
    return NextResponse.json(await listAcademyForMember(user));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not open Marriage Academy.";
    const status = message.includes("Sign in") ? 401 : message.includes("not available") || message.includes("Publish") ? 404 : 403;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  const course = String(body.courseSlug ?? "");
  const lesson = String(body.lessonSlug ?? "");
  try {
    if (body.action === "reflect") return NextResponse.json(await saveAcademyReflection(user, course, lesson, String(body.body ?? "")));
    if (body.action === "assign") {
      return NextResponse.json(await saveAcademyAssignment(user, course, lesson, String(body.body ?? ""), body.shared === true));
    }
    if (body.action === "save") return NextResponse.json(await setAcademySaved(user, course, lesson, body.saved !== false));
    if (body.action === "complete") return NextResponse.json(await completeAcademyLesson(user, course, lesson));
    if (body.action === "invite") return NextResponse.json(await inviteAcademyPartner(user, course));
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
