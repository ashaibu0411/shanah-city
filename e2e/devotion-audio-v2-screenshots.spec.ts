import { test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const artifactDir = path.join(process.cwd(), "docs/devotions/audio-v2-screenshots");
const DEVOTION_ID = process.env.DEVOTION_SCREENSHOT_ID?.trim() ?? "dev-1796015847925";

function leaderToken(): string | null {
  const file = path.join(process.cwd(), "data/follow-up-v2-qa-sessions.json");
  if (!fs.existsSync(file)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8")) as { leader?: { token?: string } };
    return data.leader?.token?.trim() ?? null;
  } catch {
    return null;
  }
}

async function setTheme(page: import("@playwright/test").Page, theme: "light" | "dark") {
  await page.evaluate((mode) => {
    localStorage.setItem("shanah-theme", mode);
    document.documentElement.dataset.theme = mode;
    document.documentElement.classList.toggle("dark", mode === "dark");
  }, theme);
  await page.waitForTimeout(300);
}

async function shot(
  page: import("@playwright/test").Page,
  slug: string,
  width: number,
  height: number,
  theme: "light" | "dark",
  fullPage = true,
) {
  await page.setViewportSize({ width, height });
  await setTheme(page, theme);
  await page.waitForTimeout(450);
  await page.screenshot({
    path: path.join(artifactDir, `${slug}-${width}x${height}-${theme}.png`),
    fullPage,
    timeout: 90_000,
  });
}

async function stubDevotionTts(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    class FakeUtterance {
      text: string;
      rate = 1;
      pitch = 1;
      voice: SpeechSynthesisVoice | null = null;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    // @ts-expect-error test shim
    window.SpeechSynthesisUtterance = FakeUtterance;
    let speaking = false;
    const voices = [
      {
        name: "Local Test",
        lang: "en-US",
        voiceURI: "local-test",
        default: true,
        localService: true,
      },
    ] as SpeechSynthesisVoice[];
    window.speechSynthesis = {
      speak(utterance: SpeechSynthesisUtterance) {
        speaking = true;
        queueMicrotask(() => utterance.onstart?.call(utterance));
      },
      cancel() {
        speaking = false;
      },
      pause() {},
      resume() {},
      get paused() {
        return false;
      },
      get speaking() {
        return speaking;
      },
      getVoices: () => voices,
      addEventListener(type: string, listener: EventListener) {
        if (type === "voiceschanged") {
          queueMicrotask(() => listener(new Event("voiceschanged")));
        }
      },
      removeEventListener() {},
    } as SpeechSynthesis;
  });
}

async function applyLeaderSession(context: import("@playwright/test").BrowserContext, baseURL: string) {
  const token = leaderToken();
  if (!token) return false;
  const hostname = new URL(baseURL).hostname;
  await context.addCookies([
    {
      name: "shanah_session",
      value: token,
      domain: hostname,
      path: "/",
      httpOnly: true,
      secure: baseURL.startsWith("https"),
      sameSite: "Lax",
    },
  ]);
  return true;
}

test.describe("Devotional Audio V2 screenshots", () => {
  test.beforeAll(() => {
    fs.mkdirSync(artifactDir, { recursive: true });
  });

  for (const theme of ["light", "dark"] as const) {
    test(`devotions home (${theme})`, async ({ page, baseURL }) => {
      test.skip(!baseURL);
      await page.goto("/devotions", { waitUntil: "domcontentloaded", timeout: 90_000 });
      await shot(page, "devotions-home", 390, 844, theme);
      await shot(page, "devotions-home", 768, 1024, theme, false);
      await shot(page, "devotions-home", 1280, 900, theme, false);
      const archive = page.getByRole("region", { name: "Recording archive" });
      await archive.scrollIntoViewIfNeeded().catch(() => undefined);
      await shot(page, "devotions-archive", 390, 844, theme, false);
    });

    test(`devotion read (${theme})`, async ({ page, baseURL }) => {
      test.skip(!baseURL);
      const res = await page.goto(`/devotions/${DEVOTION_ID}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
      if (!res?.ok()) return;
      await shot(page, "devotion-read", 390, 844, theme);
      await shot(page, "devotion-read", 1280, 900, theme, false);
    });

    test(`listen UI (${theme})`, async ({ page, baseURL }) => {
      test.skip(!baseURL);
      const res = await page.goto(`/devotions/${DEVOTION_ID}?mode=listen`, {
        waitUntil: "domcontentloaded",
        timeout: 90_000,
      });
      if (!res?.ok()) return;
      const toggle = page.getByRole("button", { name: /Listen to Devotion/i });
      if (await toggle.isVisible().catch(() => false)) await toggle.click();
      await page.getByLabel("Devotion audio player").or(page.getByRole("button", { name: /^Play audio$/i })).first().waitFor({ state: "visible", timeout: 15_000 }).catch(() => undefined);
      await shot(page, "devotion-listen-player", 390, 844, theme);
      await shot(page, "devotion-listen-player", 1280, 900, theme, false);
    });
  }

  for (const theme of ["light", "dark"] as const) {
    test(`offline downloads page (${theme})`, async ({ page, baseURL }) => {
      test.skip(!baseURL);
      await page.goto("/devotions/offline/index.html", { waitUntil: "domcontentloaded", timeout: 60_000 });
      await shot(page, "devotions-offline", 390, 844, theme);
      if (theme === "light") await shot(page, "devotions-offline", 1280, 900, theme, false);
    });
  }

  test("mini-player while navigating (light)", async ({ page, baseURL }) => {
    test.setTimeout(120_000);
    test.skip(!baseURL);
    await stubDevotionTts(page);
    const res = await page.goto(`/devotions/${DEVOTION_ID}?mode=listen`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    if (!res?.ok()) return;
    if (await page.getByRole("dialog", { name: /PrismaClientKnownRequestError/i }).isVisible().catch(() => false)) {
      test.skip(true, "Database unreachable — set PLAYWRIGHT_BASE_URL to staging with VERCEL_AUTOMATION_BYPASS_SECRET");
    }
    await page.getByRole("button", { name: /Listen to Devotion/i }).click().catch(() => undefined);
    const play = page.getByRole("button", { name: /^Play audio$/i });
    if (await play.isVisible().catch(() => false)) {
      await play.click().catch(() => undefined);
    }
    const mini = page.getByRole("region", { name: "Devotion mini player" });
    const visible = await mini.waitFor({ state: "visible", timeout: 25_000 }).then(() => true).catch(() => false);
    if (!visible) return;
    await page.goto("/devotions", { waitUntil: "domcontentloaded", timeout: 60_000 });
    await mini.waitFor({ state: "visible", timeout: 10_000 }).catch(() => undefined);
    if (await mini.isVisible().catch(() => false)) {
      await shot(page, "devotion-mini-player", 390, 844, "light", false);
    }
  });

  test("audio studio (publisher)", async ({ page, context, baseURL }) => {
    test.skip(!baseURL);
    test.skip(!leaderToken(), "data/follow-up-v2-qa-sessions.json leader token required");
    await applyLeaderSession(context, baseURL!);
    await page.goto("/admin/devotions", { waitUntil: "domcontentloaded", timeout: 90_000 });
    const edit = page.getByRole("button", { name: "Edit" }).first();
    if (await edit.isVisible().catch(() => false)) {
      await edit.click();
      await page.getByRole("region", { name: "Devotional Audio Studio" }).waitFor({ state: "visible", timeout: 30_000 });
    }
    await shot(page, "devotion-audio-studio", 390, 844, "light", true);
    await shot(page, "devotion-audio-studio", 1280, 900, "dark", true);
    await shot(page, "devotion-ai-voices", 390, 844, "light", false);
  });
});