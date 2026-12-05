import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  isConfirmedCommunityQaAuthorEmail,
  isConfirmedCommunityQaContent,
} from "../src/lib/community-qa-content";
import { isAllowedCommunityStreamPathname } from "../src/lib/community-blob";
import {
  communityPosterAccess,
  communityPosterProxyPath,
  communityPosterWritesAllowed,
  presentCommunityPostForViewer,
} from "../src/lib/community-poster";
import { isAllowedCommunityPosterUrl } from "../src/lib/community-media-shared";
import { openCommunityPoster } from "../src/lib/community-poster-server";
import { parseCommunityPostMediaItems } from "../src/lib/community-post-media";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

assert(
  isConfirmedCommunityQaContent({
    author: "QA Member A",
    content: "Synthetic worship clip for Community highlights (QA only).",
    mediaUrl: "/uploads/community/videos/qa-v5-synthetic-clip.mp4",
  }),
  "synthetic clip should be excluded",
);

assert(
  isConfirmedCommunityQaContent({
    author: "QA Member A",
    content: "Synthetic testimony — grateful for the week.",
  }),
  "QA author plus synthetic testimony should be excluded",
);

assert(
  isConfirmedCommunityQaContent({
    author: "Jordan Lee",
    content: "Worship night snapshot (synthetic QA asset).",
    mediaUrl: "/uploads/community/images/qa-v5-synthetic-worship-photo.jpg",
  }),
  "synthetic media path should be excluded even with another name",
);

assert(
  !isConfirmedCommunityQaContent({
    author: "Jordan Lee",
    content: "Grateful for worship this week and the people who served.",
  }),
  "a genuine gratitude post must stay visible",
);

assert(
  !isConfirmedCommunityQaContent({
    author: "QA Member A",
    content: "Please pray for my family this week.",
  }),
  "a display name alone must not hide a post",
);

assert(
  isConfirmedCommunityQaContent({
    authorId: "user-1794621435565",
    author: "QA Member A",
    content: "Please pray for my family this week.",
  }),
  "known fixture author id is hidden even without synthetic copy",
);

const parsed = parseCommunityPostMediaItems([
  {
    url: "/uploads/community/videos/sunday.mp4",
    type: "video",
    posterUrl: "/uploads/community/images/sunday-poster.jpg",
  },
  {
    url: "/uploads/community/videos/private.mp4",
    type: "video",
    posterUrl: "https://evil.example/poster.jpg",
  },
]);
assert(parsed[0]?.posterUrl?.includes("sunday-poster.jpg"), "stored poster is kept");
assert(!parsed[1]?.posterUrl, "a public third-party poster URL is dropped");

assert(isConfirmedCommunityQaAuthorEmail("person@shanah-city-qa.invalid"), "qa email domain");
assert(!isConfirmedCommunityQaAuthorEmail("member@shanahcity.org"), "church email stays allowed");

const css = readFileSync(
  path.join(process.cwd(), "src/app/community/community-premium-v8.css"),
  "utf8",
);
assert(!css.includes("#1877f2"), "v8 css must not use Facebook blue");
assert(!css.includes("#dd2a7b"), "v8 css must not use the Instagram gradient");
assert(css.includes("#c45d3e"), "v8 css uses Shanah clay");
assert(css.includes("#10264a"), "v8 css uses Shanah navy");
assert(css.includes("community-stories-strip--quiet"), "empty story rail can collapse");
assert(css.includes("community-v8-poster-fallback"), "highlights have a branded fallback");
assert(css.includes("8.75rem"), "the feed clears the fixed navigation");

const presented = presentCommunityPostForViewer({
  id: "post-1",
  mediaItems: [
    {
      type: "video",
      url: "/uploads/community/videos/sunday.mp4",
      posterUrl: "https://example.public.blob.vercel-storage.com/community/images/poster.jpg",
    },
  ],
});
assert(
  presented.mediaItems?.[0]?.posterUrl === communityPosterProxyPath("post-1", "/uploads/community/videos/sunday.mp4"),
  "viewers receive the poster route, not the storage URL",
);
assert(!presented.mediaItems?.[0]?.posterUrl?.includes("blob.vercel-storage.com"), "storage host is hidden");
assert(communityPosterAccess({ signedIn: false, postVisible: true, posterUrl: "poster-file:a.jpg" }) === 401, "signed-out poster access");
assert(communityPosterAccess({ signedIn: true, postVisible: false, posterUrl: "poster-file:a.jpg" }) === 404, "hidden post poster access");
assert(communityPosterAccess({ signedIn: true, postVisible: true, posterUrl: "poster-file:a.jpg" }) === 200, "visible poster access");
assert(!isAllowedCommunityStreamPathname("community/posters/frame.jpg"), "poster objects are not on the playback stream");
assert(isAllowedCommunityPosterUrl("poster-file:frame.jpg"), "private poster files are allowed in storage");
assert(
  isAllowedCommunityPosterUrl("/api/community/media/stream?pathname=community%2Fposters%2Fframe.jpg"),
  "private poster stream paths can be stored",
);
const previousVercelEnv = process.env.VERCEL_ENV;
process.env.VERCEL_ENV = "preview";
assert(!communityPosterWritesAllowed(), "preview cannot write poster records");
if (previousVercelEnv === undefined) delete process.env.VERCEL_ENV;
else process.env.VERCEL_ENV = previousVercelEnv;

const posterRoute = readFileSync(
  path.join(process.cwd(), "src/app/api/community/media/poster/route.ts"),
  "utf8",
);
assert(!posterRoute.includes("NextResponse.redirect"), "poster route must not redirect to storage");
const communityRoute = readFileSync(path.join(process.cwd(), "src/app/api/community/route.ts"), "utf8");
assert(communityRoute.includes("communityPreviewWritesBlocked"), "preview cannot write community records");
assert(posterRoute.includes("openCommunityPoster"), "poster route streams the image");
const avatarSource = readFileSync(
  path.join(process.cwd(), "src/components/community/CommunityAvatar.tsx"),
  "utf8",
);
assert(avatarSource.includes("avatarCache"), "avatars are cached by author");
assert(avatarSource.includes("onError"), "broken avatars fall back");

async function checkPrivatePosterFile() {
  const posterDir = mkdtempSync(path.join(tmpdir(), "shanah-poster-"));
  process.env.COMMUNITY_JSON_DIR = posterDir;
  process.env.MARRIAGE_E2E_ISOLATED = "1";
  mkdirSync(path.join(posterDir, "community-posters"), { recursive: true });
  writeFileSync(path.join(posterDir, "community-posters", "frame.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  const posterResponse = await openCommunityPoster("poster-file:frame.jpg");
  assert(posterResponse?.status === 200, "private poster file is readable by the server");
  assert(posterResponse?.headers.get("cache-control") === "private, no-store", "poster responses are not reusable caches");
  assert(!posterResponse?.headers.get("location"), "poster responses do not redirect");
  const posterBytes = new Uint8Array(await posterResponse!.arrayBuffer());
  assert(posterBytes[0] === 0xff && posterBytes[1] === 0xd8, "poster body is the image");
  assert((await openCommunityPoster("poster-file:../frame.jpg")) === null, "poster file names cannot escape");
  assert((await openCommunityPoster("https://evil.example/poster.jpg")) === null, "third-party poster hosts are not fetched");
  rmSync(posterDir, { recursive: true, force: true });
}

checkPrivatePosterFile().then(() => {
  console.log("community premium v8 checks passed");
}).catch((error) => {
  console.error(error);
  process.exit(1);
});
