import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

test("WhatsApp test diagnostics deny unauthenticated access and render without sending", async ({ browser }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Requires the isolated dev server and sample-only screen");
  test.setTimeout(180_000);
  const artifact = path.join(process.cwd(), "test-results/theme-qa/whatsapp-test-diagnostics");
  mkdirSync(artifact, { recursive: true });
  const guest = await browser.newContext();
  try {
    const history = await guest.request.get("/api/admin/communications?view=whatsapp-test-history");
    const provider = await guest.request.get("/api/admin/communications?view=whatsapp-test-provider&id=example");
    expect(history.status()).toBe(403);
    expect(provider.status()).toBe(403);
  } finally { await guest.close(); }

  for (const view of [
    { name: "mobile-light", width: 390, height: 844, theme: "light" },
    { name: "mobile-dark", width: 390, height: 844, theme: "dark" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light" },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
  ]) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      const posts: string[] = [];
      await context.route("**/api/admin/communications**", async route => {
        if (route.request().method() !== "GET") { posts.push(route.request().url()); await route.abort(); return; }
        await route.continue();
      });
      await page.goto("/admin/communications?section=history&sample=1", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "WhatsApp controlled tests" })).toBeVisible();
      if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
      await page.getByLabel("Channel", { exact: true }).selectOption("whatsapp");
      await expect(page.getByText("Error code: 63049")).toBeVisible();
      await expect(page.getByText(/Sent, delivery unconfirmed/)).toBeVisible();
      await expect(page.getByRole("button", { name: "Check current Twilio status" }).first()).toBeDisabled();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.screenshot({ path: path.join(artifact, `${view.name}-history.png`), fullPage: true });
      await page.getByLabel("Channel", { exact: true }).selectOption("sms");
      await expect(page.getByRole("heading", { name: "WhatsApp controlled tests" })).toHaveCount(0);
      await page.goto("/admin/communications?section=templates&sample=1", { waitUntil: "domcontentloaded" });
      await page.getByLabel("Filter WhatsApp templates").selectOption("rejected");
      await expect(page.getByRole("button", { name: /First-time visitor welcome/ })).toBeVisible();
      await expect(page.getByRole("button", { name: /Contribution acknowledgment/ })).toHaveCount(0);
      await page.getByRole("button", { name: /First-time visitor welcome/ }).click();
      await expect(page.getByText("WhatsApp Marketing templates cannot be delivered to U.S. recipients.", { exact: false })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.screenshot({ path: path.join(artifact, `${view.name}-templates.png`), fullPage: true });
      expect(posts).toEqual([]);
    } finally { await context.close(); }
  }
});
