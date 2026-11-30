import { readFileSync } from "node:fs";
import { test, expect, type BrowserContext, type Locator, type Page } from "@playwright/test";

type Actor = { cookie: string };
type ChatFixture = {
  sender: Actor;
  recipient: Actor;
  other: Actor;
  threadId: string;
  groupId: string;
};

function readFixture(): ChatFixture {
  const file = process.env.PLAYWRIGHT_CHAT_FIXTURE;
  if (!file) throw new Error("PLAYWRIGHT_CHAT_FIXTURE must point to an isolated fixture with three signed-in accounts, a threadId, and a groupId.");
  return JSON.parse(readFileSync(file, "utf8")) as ChatFixture;
}

async function signedIn(context: BrowserContext, baseURL: string, actor: Actor) {
  const equals = actor.cookie.indexOf("=");
  await context.addCookies([{ name: actor.cookie.slice(0, equals), value: actor.cookie.slice(equals + 1), url: baseURL }]);
}

async function hold(page: Page, target: Locator, browserName: string) {
  await target.scrollIntoViewIfNeeded();
  if (browserName === "chromium") {
    const bounds = await target.boundingBox();
    if (!bounds) throw new Error("Missing long-press target.");
    const session = await page.context().newCDPSession(page);
    try {
      const { x, y } = bounds;
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart", touchPoints: [{ x: x + bounds.width / 2, y: y + bounds.height / 2 }],
      });
      await page.waitForTimeout(650);
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } finally {
      await session.detach();
    }
  } else {
    // Playwright WebKit exposes tap but has no touch-hold input protocol.
    await target.evaluate(async (element) => {
      const bounds = element.getBoundingClientRect();
      const options = { bubbles: true, pointerType: "touch", pointerId: 1, isPrimary: true,
        clientX: bounds.left + bounds.width / 2, clientY: bounds.top + bounds.height / 2 };
      element.dispatchEvent(new PointerEvent("pointerdown", options));
      await new Promise((resolve) => setTimeout(resolve, 650));
      element.dispatchEvent(new PointerEvent("pointerup", options));
    });
  }
}

function photoFixture() {
  // A real 120 × 80 image generated without a third-party network request.
  const width = 120;
  const height = 80;
  const rowBytes = width * 3;
  const bitmap = Buffer.alloc(54 + rowBytes * height, 0);
  bitmap.write("BM");
  bitmap.writeUInt32LE(bitmap.length, 2);
  bitmap.writeUInt32LE(54, 10);
  bitmap.writeUInt32LE(40, 14);
  bitmap.writeInt32LE(width, 18);
  bitmap.writeInt32LE(height, 22);
  bitmap.writeUInt16LE(1, 26);
  bitmap.writeUInt16LE(24, 28);
  for (let i = 54; i < bitmap.length; i += 3) {
    bitmap[i] = 170;
    bitmap[i + 1] = 115;
    bitmap[i + 2] = 37;
  }
  return { name: "test-picture.bmp", mimeType: "image/bmp", buffer: bitmap };
}

for (const surface of ["private", "group", "team-connect", "ministry-home"] as const) {
  test(`${surface}: touch actions, picture viewer, and deletion across accounts`, async ({ page, context, browser, browserName, baseURL }, info) => {
    const fixture = readFixture();
    const origin = baseURL!;
    const scope = surface === "private" ? { threadId: fixture.threadId }
      : { groupId: surface === "group" ? fixture.groupId : "group-choir" };
    const endpoint = "threadId" in scope ? "/api/messages" : "/api/groups/chat";
    const target = surface === "private" ? `/messages?thread=${fixture.threadId}`
      : surface === "group" ? `/messages?group=${fixture.groupId}`
      : surface === "team-connect" ? "/groups/group-choir/connect?tab=chat" : "/groups/group-choir";
    const remove = (actor: Actor, messageId: string, action: string) => context.request.post(endpoint, {
      headers: { cookie: actor.cookie }, data: { ...scope, action, messageId },
    });

    await signedIn(context, origin, fixture.sender);
    await context.addInitScript((theme) => localStorage.setItem("shanah-app-theme", theme), surface === "private" || surface === "team-connect" ? "light" : "dark");
    const content = `Chat action test ${surface} ${Date.now()}`;
    const text = await context.request.post(endpoint, { data: { ...scope, content } });
    expect(text.status()).toBe(201);
    const textId = (await text.json()).message.id;

    await page.goto(target);
    const textRow = page.locator(`[id="chat-msg-${textId}"]`);
    const sheet = page.getByRole("dialog", { name: "Message actions" });
    await textRow.getByRole("button", { name: "Message actions" }).tap();
    await expect(sheet.getByRole("button", { name: "Copy text" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Delete for me" })).toBeVisible();
    await page.screenshot({ scale: "css", path: info.outputPath("three-dot-sheet.png") });
    await sheet.getByRole("button", { name: "Cancel", exact: true }).tap();
    await expect(sheet).toBeHidden();

    await hold(page, textRow.getByText(content, { exact: true }), browserName);
    await expect(sheet.getByRole("button", { name: "Copy text" })).toBeVisible();
    await sheet.getByRole("button", { name: "Cancel", exact: true }).tap();

    const uploadResponse = page.waitForResponse((response) => response.url().endsWith("/api/chat/attachment") && response.request().method() === "POST");
    await page.locator('input[type="file"][accept*="image/heic"]').last().setInputFiles(photoFixture());
    const upload = await uploadResponse;
    expect(upload.status(), await upload.text()).toBe(201);
    let photoId: string;
    if (surface === "private" || surface === "group") {
      const sendResponse = page.waitForResponse((response) => response.url().endsWith(endpoint) && response.status() === 201, { timeout: 25_000 });
      await page.getByRole("button", { name: /^Send( message)?$/i }).last().tap();
      photoId = (await (await sendResponse).json()).message.id;
    } else {
      // Seed the sent message through the same authenticated endpoint after the real composer upload.
      const sent = await context.request.post(endpoint, { data: { ...scope, ...(await upload.json()) } });
      expect(sent.status()).toBe(201);
      photoId = (await sent.json()).message.id;
    }
    const photoRow = page.locator(`[id="chat-msg-${photoId}"]`);
    const picture = photoRow.getByRole("button", { name: "Open picture" });
    const startUrl = page.url();
    await picture.tap();
    const viewer = page.getByRole("dialog", { name: "Shared picture" });
    await expect(viewer.getByRole("img")).toBeVisible();
    await viewer.getByRole("img").evaluate((image: HTMLImageElement) => image.decode());
    expect(page.url()).toBe(startUrl);
    await page.screenshot({ scale: "css", path: info.outputPath("picture-viewer.png") });
    await viewer.getByRole("button", { name: "Close picture" }).tap();

    await hold(page, picture.locator("img"), browserName);
    await expect(sheet.getByRole("button", { name: "Save picture" })).toBeVisible();
    await page.screenshot({ scale: "css", path: info.outputPath("picture-action-sheet.png") });
    await sheet.getByRole("button", { name: "Cancel", exact: true }).tap();
    await picture.tap();
    await expect(viewer).toBeVisible();
    await viewer.getByRole("button", { name: "Close picture" }).tap();

    const recipient = await browser.newContext({ ...info.project.use, baseURL: origin });
    try {
      await signedIn(recipient, origin, fixture.recipient);
      const otherPage = await recipient.newPage();
      await otherPage.goto(target);
      const otherText = otherPage.locator(`[id="chat-msg-${textId}"]`);
      const otherPicture = otherPage.locator(`[id="chat-msg-${photoId}"]`).getByRole("button", { name: "Open picture" });
      await expect(otherPicture).toBeVisible();
      await otherText.getByRole("button", { name: "Message actions" }).tap();
      const otherSheet = otherPage.getByRole("dialog", { name: "Message actions" });
      await expect(otherSheet.getByRole("button", { name: "Delete for everyone" })).toHaveCount(0);
      await otherSheet.getByRole("button", { name: "Delete for me", exact: true }).tap();
      await expect(otherText).toHaveCount(0);
      await otherPage.reload();
      await expect(otherPicture).toBeVisible();
      await expect(otherText).toHaveCount(0);
      await expect(textRow).toBeVisible();
      expect((await remove(fixture.recipient, photoId, "delete")).status()).toBe(403);
      expect([403, 404]).toContain((await remove(fixture.other, photoId, "deleteForMe")).status());

      await photoRow.getByRole("button", { name: "Message actions" }).tap();
      await sheet.getByRole("button", { name: "Delete for everyone", exact: true }).tap();
      await expect(sheet.getByText("Delete this message for everyone?")).toBeVisible();
      await page.screenshot({ scale: "css", path: info.outputPath("delete-confirmation.png") });
      await sheet.getByRole("button", { name: "Delete for everyone", exact: true }).tap();
      await expect(picture).toHaveCount(0);
      await expect(otherPicture).toHaveCount(0, { timeout: 15_000 });
      await page.reload();
      await expect(textRow).toBeVisible();
      await expect(picture).toHaveCount(0);
    } finally {
      await recipient.close();
    }
  });
}
