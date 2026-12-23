import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

const origin = "http://127.0.0.1:3117";
const api = "/api/vision/meetings";
const route = "/leadership/vision/recordings";
const title = "Synthetic meeting intelligence review";
const artifacts = path.join(process.cwd(), "test-results", "vision-meeting-intelligence");
const views = [
  { name: "phone-light", width: 390, height: 844, theme: "light" },
  { name: "phone-dark", width: 390, height: 844, theme: "dark" },
  { name: "desktop-light", width: 1280, height: 900, theme: "light" },
  { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
];
function wave(marker: number) {
  const bytes = Buffer.alloc(44 + 32_000);
  bytes.write("RIFF", 0); bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8); bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22); bytes.writeUInt32LE(16_000, 24); bytes.writeUInt32LE(32_000, 28);
  bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34); bytes.write("data", 36);
  bytes.writeUInt32LE(32_000, 40);
  for (let offset = 44; offset < bytes.length; offset += 2) bytes.writeInt16LE(marker, offset);
  return bytes;
}
async function login(context: BrowserContext, actor: "owner" | "associate" | "member") {
  // Session rows seeded only in the disposable loopback Postgres database.
  await context.addCookies([{ name: "shanah_session", value: "vision-qa-" + actor + "-local-only-session", url: origin, httpOnly: true, sameSite: "Lax" }]);
}
async function open(page: Page, meetingId: string, view: typeof views[number]) {
  await page.setViewportSize({ width: view.width, height: view.height });
  await page.goto(route, { waitUntil: "domcontentloaded" });
  await page.evaluate(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("combobox", { name: "Open meeting", exact: true }).selectOption(meetingId);
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
  else await expect(page.locator("html")).not.toHaveClass(/dark/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  await page.evaluate(() => document.fonts.ready);
}
async function readyForConsent(page: Page) {
  await page.getByLabel("All participants have agreed to recording and private meeting processing.").check();
}

test("real private meeting API, bounded provider checkpoint recovery, role denial and reviewed action release", async ({ browser }) => {
  test.skip(process.env.GITHUB_ACTIONS !== "true" || process.env.VISION_MEETING_LOCAL_QA !== "1", "Dedicated disposable Postgres CI only");
  mkdirSync(artifacts, { recursive: true });
  // No browser egress: all application and model interactions stay on loopback.
  const contexts = await Promise.all(["owner", "associate", "member", "unsigned"].map(async () => {
    const context = await browser.newContext({ baseURL: origin, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    context.setDefaultTimeout(20_000);
    context.setDefaultNavigationTimeout(45_000);
    await context.route("**/*", request => {
      const url = request.request().url();
      return url.startsWith(origin + "/") || url.startsWith("blob:") || url.startsWith("data:") ? request.continue() : request.abort();
    });
    return context;
  }));
  const [owner, associate, member, unsigned] = contexts;
  let stage = "authorization";
  let diagnosticPage: Page | undefined;
  try {
    await login(owner, "owner"); await login(associate, "associate"); await login(member, "member");
    expect((await unsigned.request.get(api)).status()).toBe(401);
    const available = await owner.request.get(api);
    expect(available.status()).toBe(200);
    expect((await available.json()).capabilities.aiReady).toBe(true);
    const createData = { action: "create", title, meetingOn: "2027-01-10", ministryKey: "young-adults" };
    expect((await owner.request.post(api, { data: { ...createData, consent: false } })).status()).toBe(400);
    expect((await member.request.post(api, { data: { ...createData, consent: true } })).status()).toBe(403);

    stage = "create consent and meeting";
    const page = await owner.newPage();
    diagnosticPage = page;
    page.on("dialog", dialog => dialog.accept());
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Meeting Library & Action Releases" })).toBeVisible();
    // Wait for the authenticated client capability load, not just server-rendered markup.
    await expect(page.getByText("AI provider: custom · structured chat yes · transcription yes", { exact: true })).toBeVisible();
    await page.getByRole("combobox", { name: "Ministry workspace", exact: true }).selectOption("young-adults");
    await expect(page.getByRole("combobox", { name: "Ministry workspace", exact: true })).toHaveValue("young-adults");
    await page.getByRole("textbox", { name: "Title", exact: true }).fill(title);
    await page.getByLabel("Date", { exact: true }).fill("2027-01-10");
    await expect(page.getByRole("button", { name: "Create meeting" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Start recording" })).toBeDisabled();
    await readyForConsent(page);
    await expect(page.getByRole("button", { name: "Create meeting" })).toBeEnabled();
    await page.getByRole("button", { name: "Create meeting" }).click();
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    const meetingId = await page.getByRole("combobox", { name: "Open meeting", exact: true }).inputValue();
    expect(meetingId).not.toBe("");
    const created = await owner.request.get(api + "?meetingId=" + meetingId);
    expect((await created.json()).meeting.consentConfirmedAt).toBeTruthy();
    stage = "private meeting access denial";
    for (const context of [associate, member]) {
      expect((await context.request.get(api + "?meetingId=" + meetingId)).status()).toBe(403);
      expect((await context.request.get(api + "/recordings?meetingId=" + meetingId)).status()).toBe(403);
      expect((await context.request.post(api, { data: { action: "request-transcription", meetingId, allRecordings: true } })).status()).toBe(403);
      expect((await (await context.request.get(api)).json()).meetings.map((m: { id: string }) => m.id)).not.toContain(meetingId);
    }
    await expect(page.getByRole("button", { name: "Run AI transcription" })).toBeDisabled();
    stage = "private local recording upload";
    for (const [name, marker] of [["first.wav", 1234], ["second.wav", 2345]] as const) {
      await page.getByLabel("Open audio file (up to 100 MB per segment)").setInputFiles({ name, mimeType: "audio/wav", buffer: wave(marker) });
      await page.getByRole("button", { name: "Upload recording securely" }).click();
      await expect(page.getByText("Recording uploaded to secure meeting storage.", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Remove audio" }).click();
    }
    await expect(page.getByText("Secure recordings (2)", { exact: true })).toBeVisible();
    stage = "checkpoint failure and privacy";
    await page.getByRole("button", { name: "Run AI transcription" }).click();
    // The loopback-only fake provider accepts the first real PCM request and fails the second.
    await expect(page.getByText(/Ask Shepherd transcription failed on audio part/)).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText("1 of 2 recordings complete · 1 audio parts saved.", { exact: true })).toBeVisible();
    const progress = await owner.request.get(api + "?meetingId=" + meetingId);
    const partial = (await progress.json()).meeting;
    expect(partial.transcriptionJob).toMatchObject({ completedRecordings: 1, totalRecordings: 2, completedParts: 1 });
    expect(partial.transcript).toBe(""); expect(partial.minutes).toBe("");
    expect(partial.transcriptDrafts).toHaveLength(0); expect(partial.transcriptionJob).not.toHaveProperty("checkpoint");
    expect(partial.recordings.every((r: object) => !("storageRef" in r))).toBe(true);
    expect((await owner.request.post(api, { data: { action: "approve-minutes", meetingId } })).status()).toBe(409);
    for (const view of views) {
      stage = "progress visual " + view.name;
      await open(page, meetingId, view);
      await expect(page.getByRole("button", { name: "Resume transcription" })).toBeDisabled();
      await readyForConsent(page);
      await expect(page.getByRole("button", { name: "Resume transcription" })).toBeEnabled();
      const panel = page.locator("section").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
      await panel.screenshot({ path: path.join(artifacts, view.name + "-progress.png") });
    }
    stage = "complete transcription and private draft";
    await page.getByRole("button", { name: "Resume transcription" }).click();
    await expect(page.getByText("AI transcription and draft minutes generated for review.", { exact: true })).toBeVisible({ timeout: 90_000 });
    const complete = (await (await owner.request.get(api + "?meetingId=" + meetingId)).json()).meeting;
    expect(complete.transcript).toContain("blue checklist");
    expect(complete.transcript).toContain("twelve paper folders");
    expect(complete.transcriptionJob).toBeNull(); expect(complete.approvedAt).toBeNull();
    expect(complete.transcriptDrafts).toHaveLength(1); expect(complete.actions).toHaveLength(0);
    expect(complete.transcriptDrafts[0].extractedJson.actionItems[0].suggestedDueDate).toBe("2027-01-15");
    for (const view of views) {
      stage = "review visual " + view.name;
      await open(page, meetingId, view);
      await expect(page.getByRole("textbox", { name: "Meeting minutes", exact: true })).toHaveValue(/blue checklist/);
      await page.getByText("AI draft extraction (1)", { exact: true }).click();
      await expect(page.getByText("Decisions:", { exact: true })).toBeVisible();
      await expect(page.getByText("Suggested actions:", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Approve minutes" })).toBeEnabled();
      const panel = page.locator("section").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
      await panel.screenshot({ path: path.join(artifacts, view.name + "-review.png") });
      await page.screenshot({ path: path.join(artifacts, view.name + ".png"), fullPage: true });
    }
    stage = "action review and approval invalidation";
    await page.getByRole("combobox", { name: "Ministry", exact: true }).selectOption("vision-qa-plan");
    await page.getByRole("combobox", { name: "Responsible leader", exact: true }).selectOption("vision-qa-associate");
    await page.getByRole("textbox", { name: "Action", exact: true }).fill("Prepare twelve paper folders");
    await page.getByRole("textbox", { name: "Details", exact: true }).fill("Reviewed synthetic action from meeting draft.");
    await page.getByLabel("Due date", { exact: true }).fill("2027-01-15");
    await page.getByRole("button", { name: "Save draft action" }).click();
    await expect(page.getByText("Private action draft saved.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve & assign" })).toBeDisabled();
    await page.getByRole("button", { name: "Mark reviewed" }).click();
    await expect(page.getByText("Action reviewed and ready for release.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Approve minutes" }).click();
    await expect(page.getByRole("button", { name: "Minutes approved" })).toBeDisabled();
    // Editing reviewed minutes must invalidate approval before any action release.
    await page.getByRole("textbox", { name: "Meeting minutes", exact: true }).fill(complete.minutes + "\nPastoral review: confirm the count.");
    await page.getByRole("button", { name: "Save notes" }).click();
    await expect(page.getByText(/Prior approval was invalidated/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve & assign" })).toBeDisabled();
    await page.getByRole("button", { name: "Approve minutes" }).click();
    await page.getByRole("button", { name: "Mark reviewed" }).click();
    await page.getByRole("button", { name: "Approve & assign" }).click();
    await expect(page.getByText("Released to accountability", { exact: true })).toBeVisible();
    const released = (await (await owner.request.get(api + "?meetingId=" + meetingId)).json()).meeting;
    expect(released.actions[0]).toMatchObject({ status: "released", assigneeId: "vision-qa-associate" });
    expect(released.actions[0].milestoneId).toBeTruthy();

    // Explicitly invited Associate Pastor can read/edit the assigned ministry;
    // the same assignment alone never grants ordinary-members access or approval.
    stage = "explicit participant and ministry authorization";
    const invited = await owner.request.post(api, { data: { ...createData, title: "Synthetic participant meeting", consent: true, participants: ["vision-qa-associate"] } });
    expect(invited.status()).toBe(201);
    const invitedId = (await invited.json()).meeting.id;
    expect((await associate.request.get(api + "?meetingId=" + invitedId)).status()).toBe(200);
    expect((await member.request.get(api + "?meetingId=" + invitedId)).status()).toBe(403);
    expect((await associate.request.post(api, { data: { action: "save-notes", meetingId: invitedId, minutes: "Synthetic participant note", transcript: "" } })).status()).toBe(200);
    expect((await associate.request.post(api, { data: { action: "approve-minutes", meetingId: invitedId } })).status()).toBe(403);
    expect((await associate.request.post(api, { data: { action: "request-transcription", meetingId: invitedId, allRecordings: true } })).status()).toBe(409);
    expect((await associate.request.post(api, { data: { ...createData, ministryKey: "worship", consent: true } })).status()).toBe(403);
    console.log("VISION_QA_PRIVATE_WORKFLOW_PASSED; loopback fake provider only; actual long provider verification remains separate.");
  } catch (error) {
    console.error("VISION_QA_FAILED_STAGE:", stage);
    // Preserve the original assertion or locator failure, including its call log.
    if (diagnosticPage) await diagnosticPage.screenshot({ path: path.join(artifacts, "failed-stage.png"), timeout: 5_000 }).catch(() => {});
    throw error;
  } finally {
    await Promise.allSettled(contexts.map(context => context.close()));
  }
});
