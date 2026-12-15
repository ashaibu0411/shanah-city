import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { assertContentEditor } from "@/lib/couple-content-server";
import {
  ensureTriviaBankSeeded,
  listTriviaQuestions,
  listTriviaReports,
  listTriviaRevisions,
  resolveTriviaReport,
  triviaCoverage,
  updateTriviaQuestion,
} from "@/lib/couple-trivia-server";
import type { TriviaQuestionRecord, TriviaStatus } from "@/lib/couple-trivia-types";

async function editor() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  return assertContentEditor(user);
}

function findDuplicates(rows: TriviaQuestionRecord[]) {
  const byQuestion = new Map<string, string[]>();
  for (const row of rows) {
    const key = row.question.trim().toLowerCase();
    const list = byQuestion.get(key) ?? [];
    list.push(row.id);
    byQuestion.set(key, list);
  }
  return [...byQuestion.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([question, ids]) => ({ question, ids }));
}

export async function GET(request: Request) {
  try {
    await editor();
    await ensureTriviaBankSeeded();
    const url = new URL(request.url);
    const status = url.searchParams.get("status") ?? "";
    const category = url.searchParams.get("category") ?? "";
    const difficulty = url.searchParams.get("difficulty") ?? "";
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const reviewQueue = url.searchParams.get("queue") === "review";
    const reportStatus = url.searchParams.get("reportStatus") ?? "open";
    const editId = url.searchParams.get("edit") ?? "";
    let items = await listTriviaQuestions({
      status: status || undefined,
      category: category || undefined,
      difficulty: difficulty || undefined,
    });
    if (reviewQueue) items = items.filter((item) => item.status === "review");
    if (q) {
      items = items.filter(
        (item) =>
          item.question.toLowerCase().includes(q) ||
          item.scriptureRef.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q),
      );
    }
    const reports = await listTriviaReports(reportStatus || undefined);
    const revisions = editId ? await listTriviaRevisions(editId) : [];
    return NextResponse.json({
      items,
      coverage: await triviaCoverage(),
      duplicates: findDuplicates(await listTriviaQuestions()),
      reports,
      revisions,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not open trivia." },
      { status: 403 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await editor();
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action ?? "");
    if (action === "update") {
      const id = String(body.id ?? "");
      const patch: Partial<TriviaQuestionRecord> = {};
      if (typeof body.question === "string") patch.question = body.question;
      if (typeof body.scriptureRef === "string") patch.scriptureRef = body.scriptureRef;
      if (typeof body.translation === "string") patch.translation = body.translation;
      if (typeof body.explanation === "string") patch.explanation = body.explanation;
      if (typeof body.takeaway === "string") patch.takeaway = body.takeaway;
      if (typeof body.category === "string") {
        patch.category = body.category as TriviaQuestionRecord["category"];
      }
      if (typeof body.difficulty === "string") {
        patch.difficulty = body.difficulty as TriviaQuestionRecord["difficulty"];
      }
      if (typeof body.status === "string") patch.status = body.status as TriviaStatus;
      if (typeof body.correctChoiceId === "string") patch.correctChoiceId = body.correctChoiceId;
      if (Array.isArray(body.choices)) {
        patch.choices = body.choices as TriviaQuestionRecord["choices"];
      }
      return NextResponse.json({ item: await updateTriviaQuestion(user.id, id, patch) });
    }
    if (action === "bulk-status") {
      const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
      const status = String(body.status ?? "") as TriviaStatus;
      const updated = [];
      for (const id of ids) {
        updated.push(await updateTriviaQuestion(user.id, id, { status }));
      }
      return NextResponse.json({ updated: updated.length });
    }
    if (action === "import") {
      const rows = Array.isArray(body.rows) ? body.rows : [];
      let imported = 0;
      let skipped = 0;
      for (const raw of rows) {
        if (!raw || typeof raw !== "object") {
          skipped += 1;
          continue;
        }
        const row = raw as Partial<TriviaQuestionRecord>;
        if (!row.id || !row.question || !Array.isArray(row.choices) || row.choices.length !== 4) {
          skipped += 1;
          continue;
        }
        const labels = row.choices.map((choice) => choice.label.trim().toLowerCase());
        if (new Set(labels).size !== 4 || !row.correctChoiceId) {
          skipped += 1;
          continue;
        }
        await updateTriviaQuestion(user.id, row.id, {
          ...row,
          status: (row.status as TriviaStatus | undefined) ?? "draft",
        });
        imported += 1;
      }
      return NextResponse.json({ imported, skipped });
    }
    if (action === "resolve-report") {
      const report = await resolveTriviaReport(user.id, String(body.reportId ?? ""), {
        status: body.status === "dismissed" ? "dismissed" : "resolved",
        resolutionNote: typeof body.resolutionNote === "string" ? body.resolutionNote : "",
      });
      return NextResponse.json({ report });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save." },
      { status: 400 },
    );
  }
}
