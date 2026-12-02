import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import {
  getUserFromSession,
  recordActivity,
  SESSION_COOKIE,
} from "@/lib/auth-server";
import { canWriteDevotions } from "@/lib/devotion-access-server";
import { devotionGroupMatchHint } from "@/lib/devotion-writers-group";
import {
  createDevotion,
  deleteDevotion,
  getDevotionById,
  getDevotions,
  updateDevotion,
} from "@/lib/devotion-server";
import { deliverDevotionPush } from "@/lib/devotion-notify-server";
import {
  estimateReadingTime,
  resolveDevotionPublishFields,
  shouldNotifyDevotionPublish,
  normalizeDevotionTags,
  type DevotionPublishMode,
} from "@/lib/devotion-utils";
import { isBibleTranslationId } from "@/lib/bible/bible-translations";

const accessError = `Devotion writing is limited to members of ${devotionGroupMatchHint()}.`;

function normalizeScriptureTranslation(value: unknown) {
  const raw = String(value ?? "").trim().toUpperCase();
  if (!raw) return undefined;
  return isBibleTranslationId(raw) ? raw : undefined;
}

function parseScheduleBody(body: Record<string, unknown>) {
  return resolveDevotionPublishFields({
    publishMode: body.publishMode as DevotionPublishMode | undefined,
    scheduleDate: body.scheduleDate ? String(body.scheduleDate) : undefined,
    scheduleTime: body.scheduleTime ? String(body.scheduleTime) : undefined,
  });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const includeUnpublished = searchParams.get("all") === "1";

  if (includeUnpublished) {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;
    const user = await getUserFromSession(token);
    if (!(await canWriteDevotions(user))) {
      return NextResponse.json({ error: accessError }, { status: 403 });
    }
    const devotions = await getDevotions({ includeUnpublished: true });
    return NextResponse.json({ devotions, canManage: true });
  }

  const tag = searchParams.get("tag")?.trim();
  const devotions = await getDevotions(tag ? { tag } : undefined);
  return NextResponse.json(
    { devotions },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const body = await request.json();

  if (!(await canWriteDevotions(user))) {
    return NextResponse.json({ error: accessError }, { status: 403 });
  }

  const title = String(body.title ?? "").trim();
  const verse = String(body.verse ?? "").trim();
  const reference = String(body.reference ?? "").trim();
  const content = String(body.content ?? "").trim();
  const prayer = String(body.prayer ?? "").trim();

  if (!title || !content) {
    return NextResponse.json(
      { error: "Title and body are required." },
      { status: 400 },
    );
  }

  const schedule = parseScheduleBody(body);
  const readingTime = estimateReadingTime({ verse, content, prayer });
  const audioUrl = body.audioUrl ? String(body.audioUrl).trim() : undefined;
  const audioName = body.audioName ? String(body.audioName).trim() : undefined;
  const tags = normalizeDevotionTags(body.tags);
  const scriptureTranslation = normalizeScriptureTranslation(body.scriptureTranslation);

  const devotion = await createDevotion(
    {
      title,
      verse,
      reference,
      content,
      prayer,
      date: schedule.date,
      readingTime,
      published: schedule.published,
      publishAt: schedule.publishAt,
      audioUrl,
      audioName,
      tags: tags.length ? tags : undefined,
      scriptureTranslation,
    },
    { id: user!.id, name: user!.name },
  );

  await recordActivity(
    user!.id,
    "devotion_published",
    schedule.published
      ? `Saved "${devotion.title}" (${schedule.publishAt ? "scheduled" : "published"})`
      : `Saved draft "${devotion.title}"`,
  );

  if (shouldNotifyDevotionPublish(devotion)) {
    await deliverDevotionPush(devotion);
  }

  revalidatePath("/");
  revalidatePath("/devotions");

  return NextResponse.json({ devotion }, { status: 201 });
}

export async function PATCH(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const body = await request.json();

  if (!(await canWriteDevotions(user))) {
    return NextResponse.json({ error: accessError }, { status: 403 });
  }

  const id = String(body.id ?? "");
  if (!id) {
    return NextResponse.json({ error: "Devotion id is required." }, { status: 400 });
  }

  const existing = await getDevotionById(id);
  if (!existing) {
    return NextResponse.json({ error: "Devotion not found." }, { status: 404 });
  }

  const schedule = parseScheduleBody(body);
  const verse = body.verse !== undefined ? String(body.verse).trim() : existing.verse;
  const reference =
    body.reference !== undefined ? String(body.reference).trim() : existing.reference;
  const content = body.content !== undefined ? String(body.content).trim() : existing.content;
  const prayer = body.prayer !== undefined ? String(body.prayer).trim() : existing.prayer;

  if (!content.trim()) {
    return NextResponse.json({ error: "Body is required." }, { status: 400 });
  }

  const devotion = await updateDevotion(id, {
    title: body.title ? String(body.title).trim() : undefined,
    verse,
    reference,
    content,
    prayer,
    date: schedule.date,
    readingTime: estimateReadingTime({ verse, content, prayer }),
    published: schedule.published,
    publishAt: schedule.publishAt,
    audioUrl:
      body.audioUrl === null
        ? null
        : body.audioUrl
          ? String(body.audioUrl).trim()
          : undefined,
    audioName:
      body.audioName === null
        ? null
        : body.audioName
          ? String(body.audioName).trim()
          : undefined,
    tags: body.tags !== undefined ? normalizeDevotionTags(body.tags) : undefined,
    scriptureTranslation:
      body.scriptureTranslation !== undefined
        ? normalizeScriptureTranslation(body.scriptureTranslation)
        : undefined,
  });

  if (devotion && shouldNotifyDevotionPublish(devotion)) {
    await deliverDevotionPush(devotion);
  }

  revalidatePath("/");
  revalidatePath("/devotions");

  return NextResponse.json({ devotion });
}

export async function DELETE(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const body = await request.json();

  if (!(await canWriteDevotions(user))) {
    return NextResponse.json({ error: accessError }, { status: 403 });
  }

  const id = String(body.id ?? "");
  const removed = await deleteDevotion(id);
  if (!removed) {
    return NextResponse.json({ error: "Devotion not found." }, { status: 404 });
  }

  revalidatePath("/");
  revalidatePath("/devotions");

  return NextResponse.json({ ok: true });
}
