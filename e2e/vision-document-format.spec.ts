import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { THEME_QA_LEADER } from "../scripts/e2e-theme-qa-setup";
import { VISION_2027_DRAFTS } from "../src/lib/vision-2027-drafts";

test("private Vision document formats inline dates and paragraphs at phone and desktop widths", async ({ browser }) => {
  test.setTimeout(180_000);
  const draft = VISION_2027_DRAFTS.find(d => d.ministryKey === "power-couples")!;
  const artifacts = path.join(process.cwd(), "test-results", "theme-qa", "vision-document-format");
  mkdirSync(artifacts, { recursive: true });
  for (const view of [
    { name: "phone-light", width: 390, height: 844, theme: "light" },
    { name: "phone-dark", width: 390, height: 844, theme: "dark" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light" },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
  ]) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      const login = await page.request.post("/api/auth", { data: { action: "signin", email: THEME_QA_LEADER.email, password: THEME_QA_LEADER.password } });
      expect(login.ok()).toBeTruthy();
      await expect.poll(async () => (await page.request.get("/api/vision/plans?planId=theme-qa-vision-a")).status()).toBe(200);
      // Confirm the real authenticated isolated API returns the full authorized fixture.
      const fixture = await page.request.get("/api/vision/plans?planId=theme-qa-vision-a");
      expect(fixture.ok()).toBeTruthy();
      const fixtureData = await fixture.json();
      expect(fixtureData.plan.id).toBe("theme-qa-vision-a");
      expect(fixtureData.plan.content).toContain("Synthetic");
      expect(Array.isArray(fixtureData.plan.assignments)).toBeTruthy();
      // Reuse the isolated authorized test plan; modify only its browser response.
      await page.route(/\/api\/vision\/plans\?planId=theme-qa-vision-a(?:&.*)?$/, async route => {
        const response = await route.fetch();
        expect(response.ok()).toBeTruthy();
        const data = await response.json();
        expect(data.plan.id).toBe("theme-qa-vision-a");
        await route.fulfill({ response, json: { ...data, plan: { ...data.plan, title: "Synthetic Power Couples formatting", content: draft.content } } });
      });
      await page.goto("/leadership/vision/theme-qa-vision-a", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Synthetic Power Couples formatting", exact: true })).toBeVisible({ timeout: 15000 });
      const reader = page.locator("#vision-direction article");
      const months = reader.getByRole("list", { name: "Proposed gathering months" });
      await expect(months).toBeVisible({ timeout: 15000 });
      await expect(months.getByRole("listitem")).toHaveCount(3);
      for (const month of ["May:", "August:", "November:"]) await expect(months.getByText(month, { exact: true })).toBeVisible();
      const body = months.locator("..");
      await expect(body.locator("p").first()).toContainText("Organize three gatherings");
      await expect(body.locator("p").last()).toContainText("approval.");
      await expect(reader.getByRole("button", { name: "Suggest a change for May", exact: true })).toHaveCount(1);
      if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      await expect.poll(() => months.evaluate(el => el.getBoundingClientRect().top - el.previousElementSibling!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(12);
      await expect.poll(() => months.getByRole("listitem").nth(1).evaluate(el => el.getBoundingClientRect().top - el.previousElementSibling!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(8);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.evaluate(() => document.fonts.ready);
      await months.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(artifacts, view.name + ".png") });
    } finally { await context.close(); }
  }
});
