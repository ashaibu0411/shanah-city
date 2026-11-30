import { cookies } from "next/headers";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canWriteDevotions } from "@/lib/devotion-access-server";
import { getDevotionById } from "@/lib/devotion-server";
import { isDevotionPubliclyVisible } from "@/lib/devotion-utils";
import { devotionRecordingUrl } from "@/lib/devotion-narration";
import { getRecording } from "@/lib/devotion-recording-store";
import { streamDevotionRecording } from "@/lib/devotion-recording-assets";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const unavailable = () => new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  if (!/^[a-f0-9]{64}$/.test(id)) return unavailable();
  try {
    const record = await getRecording(id);
    if (!record?.assetKey || !record.contentType || record.status !== "ready") return unavailable();
    const devotion = record.devotionId ? await getDevotionById(record.devotionId) : null;
    if (record.devotionId && !devotion) return unavailable();
    const published = Boolean(devotion && devotion.audioUrl === devotionRecordingUrl(id) && isDevotionPubliclyVisible(devotion));
    if (!published) {
      const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
      if (!await canWriteDevotions(user)) return unavailable();
    }
    if (new URL(request.url).searchParams.has("details")) {
      return Response.json({ chapters: record.chapters ?? [], ai: record.source === "ai" }, { headers: { "Cache-Control": "private, no-store" } });
    }
    const range = request.headers.get("range");
    return await streamDevotionRecording(record.assetKey, record.contentType, /^bytes=(?:\d+-\d*|-\d+)$/.test(range ?? "") ? range : null, published);
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
