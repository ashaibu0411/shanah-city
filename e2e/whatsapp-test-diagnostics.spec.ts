import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

const artifact = path.join(process.cwd(), "test-results/theme-qa/whatsapp-test-diagnostics");
const views = [
  { name: "mobile-light", width: 390, height: 844, theme: "light" },
  { name: "mobile-dark", width: 390, height: 844, theme: "dark" },
  { name: "desktop-light", width: 1280, height: 900, theme: "light" },
  { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
] as const;

test.describe("WhatsApp test diagnostics", () => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Requires the isolated dev server and sample-only screen");
  test.setTimeout(180_000);

  test("deny unauthenticated access", async ({ request }) => {
    const history = await request.get("/api/admin/communications?view=whatsapp-test-history", { timeout: 60_000 });
    const provider = await request.get("/api/admin/communications?view=whatsapp-test-provider&id=example", { timeout: 60_000 });
    expect(history.status()).toBe(403);
    expect(provider.status()).toBe(403);
  });

  for (const view of views) {
    test(`render and filter without sending — ${view.name}`, async ({ browser }) => {
      mkdirSync(artifact, { recursive: true });
      const context = await browser.newContext({ viewport: { width: view.width, height: view.height }, colorScheme: view.theme });
      context.setDefaultTimeout(20_000);
      context.setDefaultNavigationTimeout(90_000);
      try {
        await context.addInitScript(theme => {
          if (location.origin.startsWith("http")) localStorage.setItem("shanah-app-theme", theme);
        }, view.theme);
        const page = await context.newPage();
        const posts: string[] = [];
        await context.route("**/api/admin/communications**", async route => {
          if (route.request().method() !== "GET") { posts.push(route.request().url()); await route.abort(); return; }
          await route.continue();
        });

        await test.step("History loads, filters WhatsApp and renders recorded failures", async () => {
          await page.goto("/admin/communications?section=history&sample=1", { waitUntil: "domcontentloaded" });
          await expect(page.getByRole("heading", { name: "WhatsApp controlled tests" })).toBeVisible({ timeout: 30_000 });
          if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
          else await expect(page.locator("html")).not.toHaveClass(/dark/);
          // This empty state appears only after the sample loading effect runs.
          // A server-rendered heading or select alone does not prove hydration.
          await expect(page.getByText("No prepared messages yet.", { exact: true })).toBeVisible({ timeout: 30_000 });
          // The wrapped label also contains the option text. Match its prefix,
          // not the full concatenated label text returned by Playwright.
          const channel = page.getByLabel(/^Channel/);
          await expect(channel).toHaveCount(1, { timeout: 20_000 });
          await channel.selectOption("whatsapp");
          await expect(channel).toHaveValue("whatsapp");
          await expect(page.getByRole("heading", { name: "Prepared messages" })).toHaveCount(0);
          await expect(page.getByText("Error code: 63049")).toBeVisible();
          await expect(page.getByText(/Sent, delivery unconfirmed/)).toBeVisible();
          await expect(page.getByRole("button", { name: "Check current Twilio status" }).first()).toBeDisabled();
          expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
          await page.screenshot({ path: path.join(artifact, `${view.name}-history.png`), fullPage: true, timeout: 20_000 });
          await channel.selectOption("sms");
          await expect(channel).toHaveValue("sms");
          await expect(page.getByRole("heading", { name: "WhatsApp controlled tests" })).toHaveCount(0);
          await expect(page.getByText("No prepared messages yet.", { exact: true })).toBeVisible();
        });

        await test.step("Template rejection filter and marketing restriction render", async () => {
          await page.goto("/admin/communications?section=templates&sample=1", { waitUntil: "domcontentloaded" });
          const filter = page.getByLabel(/^Filter WhatsApp templates/);
          await expect(filter).toHaveCount(1, { timeout: 20_000 });
          // Wait for the sample catalog to hydrate before interacting.
          await expect(page.getByRole("button", { name: /First-time visitor welcome/ })).toBeVisible({ timeout: 30_000 });
          await filter.selectOption("rejected");
          await expect(filter).toHaveValue("rejected");
          await expect(page.getByRole("button", { name: /First-time visitor welcome/ })).toBeVisible();
          await expect(page.getByRole("button", { name: /Contribution acknowledgment/ })).toHaveCount(0);
          await page.getByRole("button", { name: /First-time visitor welcome/ }).click();
          await expect(page.getByText("WhatsApp Marketing templates cannot be delivered to U.S. recipients.", { exact: false })).toBeVisible();
          expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
          await page.screenshot({ path: path.join(artifact, `${view.name}-templates.png`), fullPage: true, timeout: 20_000 });
        });

        expect(posts).toEqual([]);
      } finally { await context.close(); }
    });
  }
});
