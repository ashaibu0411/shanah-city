import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  archiveAcademyCourse,
  createAcademyCourse,
  createAcademyLesson,
  listAcademyForEditor,
  previewAcademyCourse,
  publishAcademyCourse,
  reorderAcademyLessons,
  reviewAcademyCourse,
  updateAcademyCourse,
  updateAcademyLesson,
} from "@/lib/couple-academy-server";

async function currentUser() {
  const cookieStore = await cookies();
  return getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function GET(request: Request) {
  const user = await currentUser();
  const url = new URL(request.url);
  const slug = url.searchParams.get("preview") ?? "";
  try {
    if (slug) return NextResponse.json(await previewAcademyCourse(user, slug));
    return NextResponse.json(await listAcademyForEditor(user));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not open the academy editor.";
    return NextResponse.json({ error: message }, { status: message.includes("editors") ? 403 : 400 });
  }
}

export async function POST(request: Request) {
  const user = await currentUser();
  const body = (await request.json()) as Record<string, unknown>;
  const slug = String(body.slug ?? "");
  try {
    if (body.action === "create-course") {
      return NextResponse.json(await createAcademyCourse(user, {
        title: typeof body.title === "string" ? body.title : "",
        summary: typeof body.summary === "string" ? body.summary : "",
        category: typeof body.category === "string" ? body.category : "",
        certificateTitle: typeof body.certificateTitle === "string" ? body.certificateTitle : "",
      }));
    }
    if (body.action === "create-lesson") return NextResponse.json(await createAcademyLesson(user, slug, String(body.title ?? "")));
    if (body.action === "update-course") return NextResponse.json(await updateAcademyCourse(user, slug, body));
    if (body.action === "update-lesson") {
      return NextResponse.json(await updateAcademyLesson(user, slug, String(body.lessonSlug ?? ""), body));
    }
    if (body.action === "review") return NextResponse.json(await reviewAcademyCourse(user, slug));
    if (body.action === "publish") {
      return NextResponse.json(await publishAcademyCourse(user, slug, typeof body.publishAt === "string" ? body.publishAt : null));
    }
    if (body.action === "archive") return NextResponse.json(await archiveAcademyCourse(user, slug));
    if (body.action === "reorder") {
      const ids = Array.isArray(body.lessonIds) ? body.lessonIds.filter((id): id is string => typeof id === "string") : [];
      return NextResponse.json(await reorderAcademyLessons(user, slug, ids));
    }
    if (body.action === "preview") return NextResponse.json(await previewAcademyCourse(user, slug));
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the course.";
    return NextResponse.json({ error: message }, { status: message.includes("editors") ? 403 : 400 });
  }
}
