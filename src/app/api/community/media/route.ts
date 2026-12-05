import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { communityPreviewWritesBlocked } from "@/lib/community-poster";
import { saveCommunityMedia, saveCommunityPoster } from "@/lib/community-media-server";

export async function POST(request: Request) {
  if (communityPreviewWritesBlocked()) {
    return NextResponse.json(
      { error: "This preview cannot change community records." },
      { status: 403 },
    );
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    return NextResponse.json({ error: "Sign in to upload media." }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
  }

  try {
    if (String(formData.get("purpose") ?? "") === "poster") {
      const mediaUrl = await saveCommunityPoster(file);
      return NextResponse.json({ mediaUrl, mediaType: "image" });
    }
    const { mediaUrl, mediaType } = await saveCommunityMedia(file);
    return NextResponse.json({ mediaUrl, mediaType });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
