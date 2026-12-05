/**
 * Isolated Community V8.2 checks. Requires the JSON dev server on COMMUNITY_V8_BASE.
 * Does not call production or the preview deployment.
 */
import { chromium } from "@playwright/test";

const base = process.env.COMMUNITY_V8_BASE || "http://127.0.0.1:3088";
const member = process.env.COMMUNITY_V8_TOKEN || "v8-preview-session";
const outsider = process.env.COMMUNITY_V8_OUTSIDER || "v8-outsider-session";
const videoUrl = "/uploads/community/videos/v8-layout-preview.mp4";
const results = [];

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  if (!ok) console.error("FAIL", name, detail);
}

async function poster(cookie, postId) {
  const url = new URL("/api/community/media/poster", base);
  url.searchParams.set("postId", postId);
  url.searchParams.set("url", videoUrl);
  return fetch(url, {
    headers: cookie ? { cookie: `shanah_session=${cookie}` } : {},
    redirect: "manual",
  });
}

const signedOut = await poster("", "v8-video-a");
record("signed-out poster", signedOut.status === 401 && !signedOut.headers.get("location"), `status ${signedOut.status}`);

const memberPoster = await poster(member, "v8-video-a");
const memberType = memberPoster.headers.get("content-type") ?? "";
const memberCache = memberPoster.headers.get("cache-control") ?? "";
const memberBytes = new Uint8Array(await memberPoster.arrayBuffer());
record(
  "member poster bytes",
  memberPoster.status === 200 &&
    memberType.startsWith("image/") &&
    memberCache.includes("private") &&
    memberCache.includes("no-store") &&
    !memberPoster.headers.get("location") &&
    memberBytes[0] === 0xff,
  `status ${memberPoster.status} type ${memberType} cache ${memberCache}`,
);

const reused = await poster("", "v8-video-a");
record("copied poster url without session", reused.status === 401, `status ${reused.status}`);

const outsiderPublic = await poster(outsider, "v8-video-a");
record("outsider can see a public post poster", outsiderPublic.status === 200, `status ${outsiderPublic.status}`);

const outsiderGroup = await poster(outsider, "v8-group-video");
record("outsider group poster", outsiderGroup.status === 404, `status ${outsiderGroup.status}`);

const memberGroup = await poster(member, "v8-group-video");
record("member group poster", memberGroup.status === 200, `status ${memberGroup.status}`);

const hiddenQa = await poster(member, "qa-hidden");
record("qa poster hidden", hiddenQa.status === 404, `status ${hiddenQa.status}`);

const badUpload = await fetch(`${base}/api/community/media`, {
  method: "POST",
  headers: { cookie: `shanah_session=${member}` },
  body: new FormData(),
});
record("rejected empty upload", badUpload.status === 400, `status ${badUpload.status}`);

const posterForm = new FormData();
posterForm.append("purpose", "poster");
posterForm.append("file", new Blob([memberBytes], { type: "image/jpeg" }), "retry-poster.jpg");
const posterUpload = await fetch(`${base}/api/community/media`, {
  method: "POST",
  headers: { cookie: `shanah_session=${member}` },
  body: posterForm,
});
const posterUploadBody = await posterUpload.json();
record(
  "poster upload stays private",
  posterUpload.ok &&
    typeof posterUploadBody.mediaUrl === "string" &&
    (posterUploadBody.mediaUrl.startsWith("poster-file:") ||
      posterUploadBody.mediaUrl.includes("community/posters/")) &&
    !posterUploadBody.mediaUrl.includes(".blob.vercel-storage.com"),
  posterUploadBody.mediaUrl ?? posterUploadBody.error ?? posterUpload.status,
);

const streamDenied = await fetch(
  `${base}/api/community/media/stream?pathname=${encodeURIComponent("community/posters/frame.jpg")}`,
  { headers: { cookie: `shanah_session=${member}` } },
);
record("poster path blocked on stream", streamDenied.status === 403, `status ${streamDenied.status}`);

const storyDenied = await fetch(`${base}/api/community/statuses`, {
  method: "POST",
  headers: {
    cookie: `shanah_session=${outsider}`,
    "content-type": "application/json",
  },
  body: JSON.stringify({
    mediaType: "image",
    mediaUrl: "/uploads/community/images/v8-layout-preview.jpg",
    caption: "Outsider group story",
    groupId: "group-v8-private",
  }),
});
record("outsider cannot post a group story", storyDenied.status >= 400, `status ${storyDenied.status}`);

const browser = await chromium.launch({ channel: "chrome", headless: true }).catch(() =>
  chromium.launch({ headless: true }),
);
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
await context.addCookies([{ name: "shanah_session", value: member, url: base }]);
const page = await context.newPage();
await page.goto(`${base}/community`, { waitUntil: "networkidle", timeout: 90000 });
const html = await page.content();
const visibleText = await page.locator("body").innerText();
record("feed hides storage host", !html.includes("blob.vercel-storage.com"), "html");
record("feed uses poster route", html.includes("/api/community/media/poster"), "html");
record("qa copy hidden", !visibleText.includes("Synthetic testimony"), "visible text");
record("expired story hidden", !visibleText.includes("Expired rehearsal"), "visible text");

await page.getByRole("button", { name: "Amina", exact: true }).click();
await page.getByText("Sunday rehearsal").waitFor({ timeout: 8000 });
record("photo story opens", true, "Sunday rehearsal");
await page.waitForTimeout(700);
await page.getByRole("button", { name: "Close stories" }).click();
await page.getByRole("button", { name: "Jonas", exact: true }).click();
await page.getByText("Way Maker").waitFor({ timeout: 8000 });
record("story music control", true, "Way Maker");
await page.getByRole("button", { name: "Close stories" }).click();
await page.getByRole("button", { name: "Sam", exact: true }).click();
await page.locator(".community-story-viewer video").waitFor({ timeout: 8000 });
record("video story opens", true, "video");
await page.getByRole("button", { name: "Close stories" }).click();
const seenAfter = await page.locator("button[aria-label='Amina'].community-portrait-story-card--seen").count();
record("seen story ring", seenAfter === 1, `seen ${seenAfter}`);

const players = page.locator(".community-v8-player");
if ((await players.count()) >= 2) {
  await players.nth(0).locator(".community-v8-player-play").click();
  await page.waitForTimeout(500);
  await players.nth(1).locator(".community-v8-player-play").click();
  await page.waitForTimeout(400);
  const paused = await players.nth(0).locator("video").evaluate((video) => video.paused);
  record("one feed video at a time", paused, `first paused ${paused}`);
} else {
  record("one feed video at a time", false, "players missing");
}

await page.getByPlaceholder("Search posts").fill("Synthetic testimony");
await page.waitForTimeout(300);
record("search hides qa", !(await page.locator("body").innerText()).includes("Synthetic testimony"), "search");
await page.getByPlaceholder("Search posts").fill("");

const heart = page.getByRole("button", { name: /react|like|love|heart/i }).first();
if (await heart.count()) {
  await heart.click();
  record("reaction control", true, "clicked");
} else {
  record("reaction control", false, "missing");
}

await browser.close();

if (process.env.COMMUNITY_JSON_DIR) {
  const { readFileSync, writeFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const groupsPath = join(process.env.COMMUNITY_JSON_DIR, "groups.json");
  const groups = JSON.parse(readFileSync(groupsPath, "utf8"));
  const circle = groups.find((group) => group.id === "group-v8-private");
  if (circle) {
    circle.memberIds = [];
    circle.adminIds = [];
    writeFileSync(groupsPath, JSON.stringify(groups, null, 2));
  }
  const revoked = await poster(member, "v8-group-video");
  record("revoked member loses poster", revoked.status === 404, `status ${revoked.status}`);
  if (circle) {
    circle.memberIds = ["user-v8-preview"];
    circle.adminIds = ["user-v8-preview"];
    writeFileSync(groupsPath, JSON.stringify(groups, null, 2));
  }
}

const failed = results.filter((item) => !item.ok);
console.log(JSON.stringify(results, null, 2));
if (failed.length) process.exit(1);
