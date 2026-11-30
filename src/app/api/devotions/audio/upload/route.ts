import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { cookies } from "next/headers";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canWriteDevotions } from "@/lib/devotion-access-server";
import { DEVOTION_RECORDING_MAX_BYTES } from "@/lib/devotion-narration";
import { devotionAudioTypes, devotionBlobOptions, devotionUploadPrefix } from "@/lib/devotion-recording-assets";

export async function POST(request: Request) {
  const options = devotionBlobOptions();
  if (!options) return Response.json({ error: "Direct audio upload is unavailable." }, { status: 503 });
  try {
    const body: HandleUploadBody = await request.json();
    const result = await handleUpload({
      ...options, body, request,
      async onBeforeGenerateToken(pathname) {
        const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
        if (!user || !await canWriteDevotions(user)) throw new Error("Publisher access required.");
        const prefix = devotionUploadPrefix(user.id);
        if (!pathname.startsWith(prefix) || !/^[a-f0-9-]{36}\.[a-z\d]{2,5}$/i.test(pathname.slice(prefix.length))) {
          throw new Error("Invalid audio destination.");
        }
        return { access: "private", maximumSizeInBytes: DEVOTION_RECORDING_MAX_BYTES, allowedContentTypes: [...devotionAudioTypes], addRandomSuffix: false, allowOverwrite: false };
      },
    });
    return Response.json(result);
  } catch {
    return Response.json({ error: "Audio upload was rejected. Sign in as a devotional publisher and choose a supported file." }, { status: 403 });
  }
}
