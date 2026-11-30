const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium, webkit, devices } = require("playwright");

const base = process.env.DEVOTION_TEST_URL || "http://127.0.0.1:3130";
const fixturePath = process.env.DEVOTION_TEST_FIXTURE;
if (!fixturePath) throw new Error("Set DEVOTION_TEST_FIXTURE to a JSON file with sender and recipient session cookies for an isolated test app.");
const fixture = require(path.resolve(fixturePath));
const evidence = process.env.DEVOTION_TEST_EVIDENCE || "/tmp/shanah-devotion-audio-evidence";
const engine = process.argv[2] || "chromium";
const endpoint = "/api/devotions/audio/studio";
const writer = fixture.sender;
const member = fixture.recipient;

function wave(frequency) {
  const rate = 16000;
  const samples = rate * 38;
  const bytes = Buffer.alloc(44 + samples * 2);
  bytes.write("RIFF");
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i += 1) {
    bytes.writeInt16LE(Math.round(Math.sin(i / rate * frequency * 2 * Math.PI) * 1000), 44 + i * 2);
  }
  return bytes;
}

function api(route, actor, options = {}) {
  const cookie = actor?.cookie;
  return fetch(base + route, {
    ...options,
    headers: { ...(cookie ? { cookie } : {}), ...(options.headers || {}) },
  });
}

function jsonRequest(route, actor, body, method = "POST") {
  return api(route, actor, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

async function session(browser, actor, theme) {
  const context = await browser.newContext({
    ...(engine === "webkit" ? devices["iPhone 13"] : devices["Pixel 7"]),
    baseURL: base,
    colorScheme: theme,
  });
  if (actor) {
    const eq = actor.cookie.indexOf("=");
    await context.addCookies([{ name: actor.cookie.slice(0, eq), value: actor.cookie.slice(eq + 1), url: base }]);
  }
  await context.addInitScript((mode) => localStorage.setItem("shanah-app-theme", mode), theme);
  if (engine === "webkit") {
    // The Linux test browser has no handset microphone. MediaRecorder still encodes
    // a real media stream from this generated test tone.
    await context.addInitScript(() => {
      const media = navigator.mediaDevices ?? {};
      Object.defineProperty(media, "getUserMedia", { configurable: true, value: async () => {
        const audio = new AudioContext();
        await audio.resume();
        const stream = audio.createMediaStreamDestination();
        const tone = audio.createOscillator();
        tone.connect(stream);
        tone.start();
        return stream.stream;
      } });
      if (!navigator.mediaDevices) Object.defineProperty(navigator, "mediaDevices", { value: media });
    });
  }
  const page = await context.newPage();
  page.setDefaultTimeout(45_000);
  return { context, page };
}

async function edit(page, title) {
  await page.goto("/admin/devotions", { timeout: 150_000 });
  const row = page.getByRole("heading", { name: title, exact: true }).locator("../../..");
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  const studio = page.getByRole("region", { name: "Devotional Audio Studio" });
  await studio.getByText("AI narration", { exact: true }).first().waitFor();
  return studio;
}

async function waitForAsset(studio) {
  const audio = studio.locator('audio[aria-label="Complete recording preview"]');
  await audio.waitFor();
  await audio.evaluate((element) => element.readyState || new Promise((resolve, reject) => {
    element.addEventListener("loadedmetadata", resolve, { once: true });
    element.addEventListener("error", reject, { once: true });
  }));
  return audio.getAttribute("src");
}

(async () => {
  await fs.mkdir(evidence, { recursive: true });
  const launch = engine === "webkit" ? webkit : chromium;
  const browser = await launch.launch(engine === "webkit" ? {} : { executablePath: "/usr/bin/chromium", args: [
    "--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
  ] });
  try {
    const title = `Audio Studio review ${engine} ${Date.now()}`;
    const written = {
      title, verse: "The Lord is my shepherd.", reference: "Psalm 23:1",
      content: "**Devotional Message**\nTake a moment to be still.\n\n**Prayer Points**\n1. Guide us.\n2. Give us peace.\n3. Give us grace.\n4. Strengthen us.\n5. Be near.\n\n**Declaration**\nI will trust in God.\n\n**Further Studies**\nPsalm 23:1–4\n2 Corinthians 3:18\nJohn 1:1",
      publishMode: "schedule", scheduleDate: "2098-01-07", scheduleTime: "09:00", tags: ["Trust"],
    };
    const saved = await jsonRequest("/api/devotions", writer, written);
    assert.equal(saved.status, 201, await saved.clone().text());
    const devotion = (await saved.json()).devotion;
    const id = devotion.id;
    assert.equal((await api(`${endpoint}?id=${id}`, member)).status, 403);
    assert.equal((await jsonRequest(endpoint, member, { id, action: "generate", voice: "en-US-Neural2-D", speed: 0.95 })).status, 403);
    const publicFeed = await (await api("/api/devotions")).json();
    assert.ok(!publicFeed.devotions.some((entry) => entry.id === id));
    console.log(engine, "scheduled writing and server authorization verified");

    const { context: admin, page } = await session(browser, writer, "light");
    const studio = await edit(page, title);
    await studio.getByRole("button", { name: "Generate narration" }).tap();
    await studio.getByRole("alert").getByText(/narration provider or audio storage/).waitFor();
    await studio.getByRole("button", { name: "Retry generation" }).waitFor();
    const afterFailure = await (await api(`/api/devotions?all=1`, writer)).json();
    assert.equal(afterFailure.devotions.find((item) => item.id === id).publishAt, devotion.publishAt);
    console.log(engine, "provider failure and unchanged written schedule verified");

    let recorded;
    if (!process.env.DEVOTION_TEST_SKIP_MIC) {
      await studio.getByRole("button", { name: "Record voice" }).click();
      await studio.getByRole("button", { name: /^Stop recording/ }).waitFor({ timeout: 12_000 });
      await page.waitForTimeout(1500);
      await studio.getByRole("button", { name: /^Stop recording/ }).click();
      await studio.getByRole("button", { name: "Save recording for review" }).click();
      recorded = await waitForAsset(studio);
      assert.equal((await api(recorded, member)).status, 404);
      console.log(engine, "recorded voice, played metadata and verified private preview");

    }

    const input = studio.getByLabel("Upload devotional audio");
    await input.setInputFiles({ name: "review.wav", mimeType: "audio/wav", buffer: wave(220) });
    const approval = studio.getByRole("button", { name: "Approve and attach audio" });
    await approval.waitFor();
    if (recorded) await studio.locator('audio[aria-label="Complete recording preview"][src]:not([src="' + recorded + '"])').waitFor();
    const reviewed = await waitForAsset(studio);
    await approval.click();
    await studio.getByRole("status").getByText("Scheduled", { exact: true }).waitFor();
    assert.equal((await api(reviewed, member)).status, 404);

    await input.setInputFiles({ name: "replacement.wav", mimeType: "audio/wav", buffer: wave(330) });
    const replace = studio.getByRole("button", { name: "Approve and replace audio" });
    await replace.waitFor();
    const replacement = await waitForAsset(studio);
    assert.notEqual(replacement, reviewed);
    await studio.screenshot({ path: path.join(evidence, `${engine}-studio-light.png`), scale: "css", style: "nextjs-portal { display: none !important }" });
    await replace.click();
    await studio.getByRole("status").getByText("Scheduled", { exact: true }).waitFor();
    assert.equal((await api(replacement, member)).status, 404);
    console.log(engine, "upload, preview, approval and replacement stay private before scheduled release");
    await admin.close();

    // The test runs against a local fixture. Advance the stored release timestamp
    // to exercise the same public visibility boundary without sending push notifications.
    const fixtureData = process.env.DEVOTION_TEST_DATA;
    if (!fixtureData) throw new Error("Set DEVOTION_TEST_DATA to the isolated devotion JSON store.");
    const entries = JSON.parse(await fs.readFile(fixtureData, "utf8"));
    entries.find((entry) => entry.id === id).publishAt = new Date(Date.now() - 1000).toISOString();
    await fs.writeFile(fixtureData, JSON.stringify(entries, null, 2));
    assert.equal((await api(reviewed, member)).status, 404);
    const ranged = await api(replacement, member, { headers: { Range: "bytes=0-1023" } });
    assert.equal(ranged.status, 206);
    assert.equal((await ranged.arrayBuffer()).byteLength, 1024);

    const { context: browsing, page: listening } = await session(browser, member, "light");
    await listening.goto(`/devotions/${id}?mode=listen`, { timeout: 150_000 });
    await listening.getByRole("button", { name: "Read Devotion" }).waitFor();
    const player = listening.getByRole("region", { name: "Devotion audio player" });
    await listening.waitForFunction(() => performance.getEntriesByType("resource").some((entry) => entry.name.includes("?details=1")));
    await player.getByRole("button", { name: "Play", exact: true }).tap();
    await player.getByRole("button", { name: "Pause", exact: true }).waitFor();
    const timeline = player.getByRole("slider", { name: "Playback position" });
    await listening.waitForFunction(() => Number(document.querySelector('input[aria-label="Playback position"]')?.max) === 38);
    await player.getByRole("button", { name: "Forward 15 seconds" }).click();
    await listening.waitForFunction(() => Number(document.querySelector('input[aria-label="Playback position"]')?.value) >= 14);
    await player.getByRole("button", { name: "Rewind 15 seconds" }).click();
    await listening.waitForFunction(() => Number(document.querySelector('input[aria-label="Playback position"]')?.value) < 6);
    await timeline.focus();
    await listening.keyboard.press("ArrowRight");
    await player.getByLabel("Playback speed").selectOption("1.5");
    assert.ok(await listening.evaluate(() => [...document.querySelectorAll("audio")].some((audio) => audio.playbackRate === 1.5)));
    await player.scrollIntoViewIfNeeded();
    await listening.screenshot({ path: path.join(evidence, `${engine}-member-light.png`), scale: "css", style: "nextjs-portal { display: none !important }" });
    await player.getByRole("button", { name: "Pause", exact: true }).click();
    await player.getByRole("button", { name: /^(Play|Resume)$/ }).waitFor();
    await player.getByRole("button", { name: /^(Play|Resume)$/ }).click();
    await listening.getByRole("link", { name: /All devotions/ }).first().click();
    await listening.waitForURL("**/devotions");
    await listening.getByRole("button", { name: "Expand Shanah Media Player" }).waitFor();
    await listening.waitForFunction(() => [...document.querySelectorAll("audio")].some((audio) => !audio.paused));
    console.log(engine, "published media range, duration, seek, rate, pause and persistent mini-player verified");

    await listening.goto(`/devotions/${id}?mode=listen`);
    await listening.waitForFunction(() => performance.getEntriesByType("resource").some((entry) => entry.name.includes("?details=1")));
    await player.getByRole("button", { name: "Download for offline" }).click();
    await player.getByText("Saved to this device.", { exact: true }).waitFor();
    await listening.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration("/devotions/offline/"))?.active));
    await browsing.setOffline(true);
    await listening.goto("/devotions/offline/index.html");
    await listening.getByRole("button", { name: "Play", exact: true }).click();
    await listening.waitForFunction(() => document.querySelector("audio")?.currentTime > 0);
    await listening.getByRole("button", { name: "Remove download" }).click();
    await listening.getByText("Download a recording from a devotion while connected.").waitFor();
    console.log(engine, "offline cold navigation, playback and removal verified");
    await browsing.close();

    const { context: darkAdmin, page: adminPage } = await session(browser, writer, "dark");
    await edit(adminPage, title);
    await adminPage.getByRole("region", { name: "Devotional Audio Studio" }).scrollIntoViewIfNeeded();
    await adminPage.getByRole("region", { name: "Devotional Audio Studio" }).screenshot({ path: path.join(evidence, `${engine}-studio-dark.png`), scale: "css", style: "nextjs-portal { display: none !important }" });
    await darkAdmin.close();
    const { context: darkMember, page: darkPage } = await session(browser, member, "dark");
    await darkPage.goto(`/devotions/${id}?mode=listen`);
    const darkPlayer = darkPage.getByRole("region", { name: "Devotion audio player" });
    await darkPage.waitForFunction(() => document.documentElement.classList.contains("dark"));
    await darkPlayer.getByRole("button", { name: "Play", exact: true }).waitFor();
    await darkPlayer.scrollIntoViewIfNeeded();
    await darkPage.screenshot({ path: path.join(evidence, `${engine}-member-dark.png`), scale: "css", style: "nextjs-portal { display: none !important }" });
    await darkMember.close();
    console.log(engine, "all functional browser checks passed");
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
