import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { parseYouTubeVideoId } from "@/lib/media-clips-utils";
import { saveSermonAudioFile } from "@/lib/sermon-audio-server";
import { invalidateSermonAudioOverrideCache } from "@/lib/sermon-audio-playback-server";
import {
  listSermonListenRecords,
  upsertSermonListenRecord,
} from "@/lib/stores/sermon-listen-db";
import { loadChannelSermons } from "@/lib/youtube-sermons-server";
import { isBlobConfigured } from "@/lib/use-blob";

export const runtime = "nodejs";

async function checkDatabaseReady() {
  try {
    await listSermonListenRecords(1);
    return true;
  } catch {
    return false;
  }
}

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!(await canManageAsAdmin(user))) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const [published, latestVideos, databaseReady] = await Promise.all([
    listSermonListenRecords().catch(() => [] as Awaited<ReturnType<typeof listSermonListenRecords>>),
    loadChannelSermons(8),
    checkDatabaseReady(),
  ]);

  return NextResponse.json({
    published,
    latestVideos,
    blobConfigured: isBlobConfigured(),
    databaseReady,
  });
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.includes("application/json")) {
    try {
      const body = await request.json() as HandleUploadBody;
      const result = await handleUpload({ body, request,
        onBeforeGenerateToken: async (pathname, clientPayload) => {
          const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
          if (!user || !(await canManageAsAdmin(user))) throw new Error("Admin access required.");
          const input = JSON.parse(clientPayload || "{}");
          const videoId = parseYouTubeVideoId(String(input.youtubeUrl || ""));
          if (!videoId || !/^sermons\/listen\/[a-zA-Z0-9._-]+\.(mp3|m4a|wav|ogg|webm)$/i.test(pathname)) throw new Error("Invalid sermon or audio filename.");
          return { allowedContentTypes: ["audio/mpeg","audio/mp4","audio/x-m4a","audio/wav","audio/webm","audio/ogg"], maximumSizeInBytes: 120 * 1024 * 1024, addRandomSuffix: true, tokenPayload: JSON.stringify({ videoId, title: String(input.title || "").slice(0,300), userId: user.id, userName: user.name }) };
        },
        onUploadCompleted: async ({ blob, tokenPayload }) => {
          const data = JSON.parse(tokenPayload || "{}");
          if (!data.videoId || !data.userId || !blob.pathname.startsWith("sermons/listen/")) throw new Error("Invalid upload metadata.");
          await upsertSermonListenRecord({ youtubeVideoId: data.videoId, title: data.title || undefined, audioUrl: blob.url, audioFileName: blob.pathname.split("/").pop(), uploadedById: data.userId, uploadedByName: data.userName });
          invalidateSermonAudioOverrideCache();
        },
      });
      return NextResponse.json(result);
    } catch (error) { return NextResponse.json({error: error instanceof Error ? error.message : "Upload failed."}, {status:400}); }
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!(await canManageAsAdmin(user))) return NextResponse.json({error:"Admin access required."},{status:403});
  try {
    const formData = await request.formData();
    const youtubeInput = String(formData.get("youtubeUrl") ?? formData.get("youtubeVideoId") ?? "").trim();
    const title = String(formData.get("title") ?? "").trim();
    const file = formData.get("file");

    const videoId = parseYouTubeVideoId(youtubeInput);
    if (!videoId) {
      return NextResponse.json(
        { error: "Paste a valid YouTube link or 11-character video ID." },
        { status: 400 },
      );
    }

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Choose an MP3 or M4A for Listen mode." }, { status: 400 });
    }

    const uploaded = await saveSermonAudioFile(file);
    const record = await upsertSermonListenRecord({
      youtubeVideoId: videoId,
      title: title || undefined,
      audioUrl: uploaded.url,
      audioFileName: uploaded.fileName,
      uploadedById: user!.id,
      uploadedByName: user!.name,
    });

    invalidateSermonAudioOverrideCache();

    return NextResponse.json(
      {
        ok: true,
        record,
        message: "Listen is live for this message. Members can tap Listen on the home screen and sermons page.",
      },
      { status: 201 },
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Publish failed." },
      { status: 400 },
    );
  }
}
