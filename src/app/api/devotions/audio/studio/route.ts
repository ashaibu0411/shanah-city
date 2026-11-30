import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canWriteDevotions } from "@/lib/devotion-access-server";
import { getDevotionById, updateDevotion } from "@/lib/devotion-server";
import { isDevotionPubliclyVisible } from "@/lib/devotion-utils";
import {
  DEVOTION_AI_AUDIO_NAME, DEVOTION_RATE_PER_CHARACTER, DEVOTION_RECORDING_MAX_BYTES,
  DEVOTION_SAMPLE, DEVOTION_SERVER_UPLOAD_MAX_BYTES, DEVOTION_VOICES,
  devotionNarrationSections, devotionRecordingUrl, devotionSsml,
} from "@/lib/devotion-narration";
import { devotionNarrationProvider } from "@/lib/devotion-narration-provider";
import {
  completeGeneration, getDevotionRecordings, getRecording, narrationContentHash,
  recordingKey, reserveGeneration, saveRecording,
} from "@/lib/devotion-recording-store";
import {
  devotionAudioType, devotionBlobOptions, devotionUploadPrefix, putDevotionRecording,
  recognizeDevotionAudio, verifyDirectDevotionUpload,
} from "@/lib/devotion-recording-assets";

export const maxDuration = 60;

async function authorized() {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  return user && await canWriteDevotions(user) ? user : null;
}

function issue(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function GET(request: Request) {
  const user = await authorized();
  if (!user) return issue("Audio Studio is limited to devotional publishers.", 403);
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return issue("Choose a devotion.");
  const devotion = await getDevotionById(id);
  if (!devotion) return issue("Devotion was not found.", 404);
  try {
    const provider = devotionNarrationProvider();
    const recordings: Awaited<ReturnType<typeof getDevotionRecordings>> = await getDevotionRecordings(id);
    const contentHash = narrationContentHash(devotion);
    const ssml = devotionSsml(devotionNarrationSections(devotion));
    return NextResponse.json({
      enabled: provider.available() && (Boolean(devotionBlobOptions()) || process.env.NODE_ENV === "development"),
      directUpload: Boolean(devotionBlobOptions()),
      uploadPrefix: devotionUploadPrefix(user.id),
      characters: [...ssml].length,
      canGenerate: Buffer.byteLength(ssml) <= 5000,
      estimate: [...ssml].length * DEVOTION_RATE_PER_CHARACTER,
      activeUrl: devotion.audioUrl ?? null,
      status: devotion.audioUrl ? isDevotionPubliclyVisible(devotion) ? "Published" : devotion.publishAt ? "Scheduled" : "Ready for review" : "Not generated",
      recordings: recordings.map((row) => ({
        id: row.id, source: row.source, voice: row.voice, fileName: row.fileName,
        status: row.status === "generating" && row.attemptedAt && Date.now() - row.attemptedAt.getTime() > 120_000 ? "failed" : row.status,
        url: row.assetKey ? devotionRecordingUrl(row.id) : null,
        outdated: row.contentHash !== contentHash,
        active: devotion.audioUrl === devotionRecordingUrl(row.id),
      })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return issue("Audio Studio could not load its recordings. Try again.", 503);
  }
}

export async function POST(request: Request) {
  const user = await authorized();
  if (!user) return issue("Audio Studio is limited to devotional publishers.", 403);
  try {
    const multipart = request.headers.get("content-type")?.includes("multipart/form-data");
    const fields = multipart ? Object.fromEntries(await request.formData()) : await request.json();
    const id = typeof fields.id === "string" ? fields.id : "";
    const action = fields.action;
    const devotion = id ? await getDevotionById(id) : null;
    if (!devotion) return issue("Save or select a devotion first.", 404);
    const contentHash = narrationContentHash(devotion);

    if (action === "detach") {
      const updated = await updateDevotion(id, { audioUrl: null, audioName: null });
      revalidatePath("/devotions");
      revalidatePath(`/devotions/${id}`);
      return NextResponse.json({ devotion: updated });
    }

    if (action === "approve") {
      const record = typeof fields.recordingId === "string" ? await getRecording(fields.recordingId) : null;
      if (!record || record.devotionId !== id || record.status !== "ready" || !record.assetKey) {
        return issue("Choose a recording that is ready for review.");
      }
      if (record.contentHash !== contentHash && fields.confirmOutdated !== true) {
        return issue("The text changed. Review this recording again before approving.", 409);
      }
      const updated = await updateDevotion(id, {
        audioUrl: devotionRecordingUrl(record.id),
        audioName: record.source === "ai" ? DEVOTION_AI_AUDIO_NAME : record.fileName || "Devotional recording",
      });
      revalidatePath("/devotions");
      revalidatePath(`/devotions/${id}`);
      return NextResponse.json({ devotion: updated });
    }

    if (action === "upload") {
      const file = fields.file;
      const source = fields.recorded === true || fields.recorded === "true" ? "recorded" : "uploaded";
      let assetKey: string;
      let contentType: string | null;
      let fileName: string;
      if (file instanceof File) {
        if (!file.size || file.size > DEVOTION_SERVER_UPLOAD_MAX_BYTES) return issue("Choose an audio file under 4 MB for server upload.", 413);
        const bytes = Buffer.from(await file.arrayBuffer());
        contentType = recognizeDevotionAudio(bytes, devotionAudioType(file.type) ?? "");
        if (!contentType) return issue("Choose a valid MP3, M4A, WAV, OGG, or WebM recording.");
        const digest = createHash("sha256").update(bytes).digest("hex");
        assetKey = `${devotionUploadPrefix(user.id)}${digest}`;
        fileName = file.name;
        await putDevotionRecording(assetKey, bytes, contentType);
      } else {
        const key = typeof fields.pathname === "string" ? fields.pathname : "";
        const suffix = key.slice(devotionUploadPrefix(user.id).length);
        if (!key.startsWith(devotionUploadPrefix(user.id)) || !/^[a-f0-9-]{36}\.[a-z\d]{2,5}$/i.test(suffix)) return issue("That upload does not belong to this account.");
        contentType = await verifyDirectDevotionUpload(key, DEVOTION_RECORDING_MAX_BYTES);
        if (!contentType) return issue("Choose a valid audio recording under 25 MB.");
        assetKey = key;
        fileName = typeof fields.fileName === "string" ? fields.fileName : "Devotional recording";
      }

      const record = await saveRecording({
        id: recordingKey([id, contentHash, assetKey]), devotionId: id, contentHash, source, assetKey, contentType, fileName: fileName.slice(0, 160),
      });
      return NextResponse.json({ id: record.id, url: devotionRecordingUrl(record.id) }, { status: 201 });
    }

    if (action !== "generate" && action !== "sample") return issue("Choose an audio action.");
    const provider = devotionNarrationProvider();
    if (!provider.available() || (!devotionBlobOptions() && process.env.NODE_ENV !== "development")) {
      return issue("AI narration is disabled. Recording and uploading are available.", 503);
    }
    const voice = typeof fields.voice === "string" ? fields.voice : "";
    const speed = Number(fields.speed);
    if (!DEVOTION_VOICES.some((option) => option.id === voice) || ![0.85, 0.95, 1, 1.1].includes(speed)) {
      return issue("Choose a supported voice and pacing.");
    }
    const sample = action === "sample";
    const sections = sample ? [{ label: "Introduction", text: DEVOTION_SAMPLE }] : devotionNarrationSections(devotion);
    if (Buffer.byteLength(devotionSsml(sections)) > 5000) {
      return issue("This reading exceeds the provider’s input limit. Upload a recording for this entry.", 413);
    }
    const hash = sample ? recordingKey([DEVOTION_SAMPLE]) : contentHash;
    const generationId = recordingKey([provider.id, sample ? "sample" : id, hash, voice, speed]);
    const reservation = await reserveGeneration({
      id: generationId, devotionId: sample ? null : id, contentHash: hash, source: sample ? "sample" : "ai", voice, speed,
    });
    if (reservation.state === "ready") return NextResponse.json({ id: generationId, url: devotionRecordingUrl(generationId), reused: true });
    if (reservation.state === "generating") return issue("This voice is already generating. Refresh its status in a moment.", 409);
    if (reservation.state !== "reserved" || !reservation.record) return issue("The narration budget or retry limit has been reached.", 429);
    try {
      const { bytes, chapters } = await provider.synthesize({ sections, voice, speed });
      const assetKey = `devotions/private/generated/${recordingKey([generationId, reservation.record.attempts, randomUUID()])}`;
      await putDevotionRecording(assetKey, bytes, "audio/mpeg");
      await completeGeneration(generationId, reservation.record.attempts, {
        assetKey, contentType: "audio/mpeg", fileName: DEVOTION_AI_AUDIO_NAME, chapters, status: "ready",
      });
      return NextResponse.json({ id: generationId, url: devotionRecordingUrl(generationId) }, { status: 201 });
    } catch {
      await completeGeneration(generationId, reservation.record.attempts, { status: "failed" });
      return issue("The narration provider or audio storage is unavailable. You can retry after checking the configuration.", 502);
    }
  } catch {
    return issue("Audio Studio could not complete this request. Check the recording and try again.", 503);
  }
}
