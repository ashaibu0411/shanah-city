import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

test("public About, leadership and Visit layouts preserve content and visitor actions", async ({ browser }) => {
  test.setTimeout(240_000);
  const artifacts = path.join(process.cwd(), "test-results", "theme-qa", "public-visitor");
  mkdirSync(artifacts, { recursive: true });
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
      await page.setExtraHTTPHeaders({ "x-shanah-public-home": "1" });
      await page.goto("/church-site/about", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Our Story. Our Faith. Our Purpose." })).toBeVisible();
      await expect(page.locator("#core-values .about-flip")).toHaveCount(10);
      await expect(page.locator("#beliefs .about-flip")).toHaveCount(8);
      await expect(page.locator("#pillars .about-pillar")).toHaveCount(3);
      const identity = page.locator("#mission-vision");
      await expect(identity).toBeVisible();
      const ink = await identity.evaluate(el => getComputedStyle(el).color);
      expect(ink).toBe("rgb(22, 22, 22)");
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.screenshot({ path: path.join(artifacts, view.name + "-about.png") });
      const leadership = page.getByRole("navigation", { name: "Explore About Shanah City" }).getByRole("link", { name: "Leadership" });
      await leadership.click();
      await expect(page).toHaveURL(/#leadership$/);
      const leaders = page.locator("#leadership");
      await expect(leaders).toContainText("Apostle Zaq Nombre");
      await expect(leaders).toContainText("Lady Nayram Nombre");
      await leaders.screenshot({ path: path.join(artifacts, view.name + "-leadership.png"), style: ".church-header, .church-skip { visibility: hidden !important; }" });
      const value = page.locator("#core-values .about-flip").first();
      await value.getByRole("button", { name: /Jesus at the center/ }).click();
      await expect(value.getByText("At the center of everything is Jesus.")).toBeVisible();
      await value.getByRole("button", { name: "Tap to return" }).click();
      await expect(value.getByRole("button", { name: /Jesus at the center/ })).toBeVisible();

      await page.goto("/church-site/visit", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Come as you are. Leave encouraged." })).toBeVisible();
      // A screenshot taken before the priority photo decoded appeared black in one CI viewport.
      const visitPhoto = page.locator(".church-page-intro > img");
      await expect.poll(() => visitPhoto.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBeTruthy();
      await visitPhoto.evaluate((img: HTMLImageElement) => img.decode());
      await page.evaluate(() => document.fonts.ready);
      const services = page.locator(".church-visit-service");
      await expect(services).toContainText("Friday — Glory Encounter Service");
      await expect(services).toContainText("Sunday Mornings");
      await expect(services).toContainText("380 S Potomac Street");
      await expect(services.getByRole("link", { name: "Get Directions" })).toHaveAttribute("href", /^https:\/\//);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.screenshot({ path: path.join(artifacts, view.name + "-visit.png") });
      await services.screenshot({ path: path.join(artifacts, view.name + "-service-times.png"), style: ".church-header, .church-skip { visibility: hidden !important; }" });
      await services.getByRole("link", { name: "Plan Your Visit" }).click();
      await expect(page).toHaveURL(/#plan-a-visit$/);
      const form = page.locator(".church-visit-form");
      await expect(form.getByPlaceholder("First and last name")).toBeVisible();
      await expect(form.getByPlaceholder("you@example.com")).toBeVisible();
      await expect(form.locator("button[type=submit]")).toBeVisible();
      await expect(form.getByText("Optional SMS updates:", { exact: true })).toBeVisible();
      await expect(form.getByText("Optional WhatsApp updates:", { exact: true })).toBeVisible();
      // Do not submit a guest record or initiate messages during visual QA.
      await form.screenshot({ path: path.join(artifacts, view.name + "-guest-form.png"), style: ".church-header, .church-skip { visibility: hidden !important; }" });
    } finally {
      await context.close();
    }
  }
});
