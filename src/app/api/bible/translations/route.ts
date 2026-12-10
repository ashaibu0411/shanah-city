import { NextResponse } from "next/server";
import { BIBLE_TRANSLATIONS, translationAvailability } from "@/lib/bible/bible-translations";
import { apiBibleCopyrightedEnabled } from "@/lib/bible/api-bible-passage";

export async function GET() {
  const copyrightedEnabled = apiBibleCopyrightedEnabled();
  return NextResponse.json({
    copyrightedEnabled,
    translations: BIBLE_TRANSLATIONS.map((item) => ({
      id: item.id,
      label: item.label,
      availability: translationAvailability(item.id, copyrightedEnabled),
    })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
