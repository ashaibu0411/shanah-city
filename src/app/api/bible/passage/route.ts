import { NextResponse } from "next/server";
import { fetchBiblePassage } from "@/lib/bible/passage-fetch";
import { isBibleTranslationId, DEFAULT_BIBLE_TRANSLATION, isApiBibleTranslation } from "@/lib/bible/bible-translations";
import { getClientIp } from "@/lib/rate-limit-server";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const reference = String(searchParams.get("ref") ?? "").trim().slice(0, 80);
  const translationRaw = String(searchParams.get("translation") ?? DEFAULT_BIBLE_TRANSLATION).trim().toUpperCase();

  if (!reference) {
    return NextResponse.json({ error: "Scripture reference required." }, { status: 400 });
  }

  const translationId = isBibleTranslationId(translationRaw) ? translationRaw : DEFAULT_BIBLE_TRANSLATION;
  const result = await fetchBiblePassage(reference, translationId, getClientIp(request));
  const headers = isApiBibleTranslation(translationId) ? { "Cache-Control": "private, no-store" } : undefined;
  return NextResponse.json(result, { headers });
}