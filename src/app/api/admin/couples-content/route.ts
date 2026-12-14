import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  assertContentEditor,
  bulkImportContent,
  contentCounts,
  contentRevisions,
  createEditorContent,
  editorFormats,
  listContentForEditor,
  previewContent,
  updateEditorContent,
} from "@/lib/couple-content-server";
import { saveDevotionReviewForEditor } from "@/lib/couple-shared-life-server";

async function editor() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  return assertContentEditor(user);
}

export async function GET(request: Request) {
  try {
    await editor();
    const url = new URL(request.url);
    const items = await listContentForEditor({
      q: url.searchParams.get("q") ?? "",
      status: url.searchParams.get("status") ?? "",
      category: url.searchParams.get("category") ?? "",
      kind: url.searchParams.get("kind") ?? "",
    });
    return NextResponse.json({
      items,
      counts: await contentCounts(),
      formats: editorFormats(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not open the library." },
      { status: 403 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await editor();
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action ?? "");
    if (action === "create") return NextResponse.json(await createEditorContent(user.id, body));
    if (action === "update") return NextResponse.json(await updateEditorContent(user.id, String(body.sourceKey ?? ""), body));
    if (action === "review") {
      return NextResponse.json(await saveDevotionReviewForEditor(String(body.sourceKey ?? ""), user.id, body));
    }
    if (action === "import") return NextResponse.json(await bulkImportContent(user.id, body.rows));
    if (action === "revisions") return NextResponse.json({ revisions: await contentRevisions(String(body.sourceKey ?? "")) });
    if (action === "preview") {
      const items = await listContentForEditor({ q: String(body.sourceKey ?? "") });
      const item = items.find((entry) => entry.sourceKey === body.sourceKey);
      if (!item) return NextResponse.json({ error: "That item is not in this page of results." }, { status: 404 });
      return NextResponse.json({ preview: previewContent(item) });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save." },
      { status: 400 },
    );
  }
}
