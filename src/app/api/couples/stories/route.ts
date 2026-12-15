import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  approveLoveStory,
  commentOnLoveStory,
  getLoveStoryEditor,
  listLoveStories,
  openLoveStory,
  reactToLoveStory,
  reportLoveStory,
  respondToSpotlight,
  saveAnniversaryOptIn,
  saveLoveStoryDraft,
  saveLoveStoryMedia,
  submitLoveStory,
  unpublishLoveStory,
  updateLoveStoryMedia,
} from "@/lib/couple-stories-server";

async function actor() {
  const cookieStore = await cookies();
  return getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value);
}

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const user = await actor();
  if (!user) return privateJson({ error: "Sign in required." }, 401);
  const url = new URL(request.url);
  try {
    if (url.searchParams.get("editor") === "1") return privateJson(await getLoveStoryEditor(user));
    const id = url.searchParams.get("id");
    if (id) return privateJson(await openLoveStory(user, id));
    return privateJson(await listLoveStories(user, url.searchParams.get("q") ?? ""));
  } catch (error) {
    return privateJson({ error: error instanceof Error ? error.message : "Could not open Our Love Stories." }, 403);
  }
}

export async function POST(request: Request) {
  const user = await actor();
  if (!user) return privateJson({ error: "Sign in required." }, 401);
  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action ?? "");
  try {
    if (action === "save") return privateJson(await saveLoveStoryDraft(user, body));
    if (action === "submit") return privateJson(await submitLoveStory(user));
    if (action === "approve") return privateJson(await approveLoveStory(user));
    if (action === "unpublish") return privateJson(await unpublishLoveStory(user));
    if (action === "media") {
      return privateJson(await saveLoveStoryMedia(user, {
        album: String(body.album ?? ""),
        caption: String(body.caption ?? ""),
        alt: String(body.alt ?? ""),
        takenOn: String(body.takenOn ?? ""),
        dataBase64: String(body.dataBase64 ?? ""),
        peopleConsent: body.peopleConsent === true,
      }));
    }
    if (action === "media-update") {
      return privateJson(await updateLoveStoryMedia(user, {
        mediaId: String(body.mediaId ?? ""),
        remove: body.remove === true,
        caption: typeof body.caption === "string" ? body.caption : undefined,
        alt: typeof body.alt === "string" ? body.alt : undefined,
        sortOrder: typeof body.sortOrder === "number" ? body.sortOrder : undefined,
        cover: body.cover === true,
      }));
    }
    if (action === "comment") return privateJson(await commentOnLoveStory(user, String(body.profileId ?? ""), String(body.body ?? "")));
    if (action === "react") return privateJson(await reactToLoveStory(user, String(body.profileId ?? ""), String(body.kind ?? "")));
    if (action === "report") return privateJson(await reportLoveStory(user, String(body.targetType ?? ""), String(body.targetId ?? ""), String(body.reason ?? "")));
    if (action === "anniversary") {
      return privateJson(await saveAnniversaryOptIn(user, {
        shareMonthDay: body.shareMonthDay === true,
        shareYear: body.shareYear === true,
        shareDuration: body.shareDuration === true,
      }));
    }
    if (action === "spotlight") return privateJson(await respondToSpotlight(user, String(body.spotlightId ?? ""), body.accept === true));
    return privateJson({ error: "Unknown action." }, 400);
  } catch (error) {
    return privateJson({ error: error instanceof Error ? error.message : "Could not update the story." }, 400);
  }
}
