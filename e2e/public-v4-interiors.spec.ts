import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const pages = [
  { route: "about", heading: /Our Story. Our Faith. Our Purpose./, cta: 'a[href="/visit"]', section: "#mission-vision", copy: ".about-identity-body" },
  { route: "visit", heading: /Come as you are/, cta: '.church-visit-service a[href="#plan-a-visit"]', section: ".church-visit-service", copy: ".church-intro-description" },
  { route: "ministries", heading: /There's a place for you/, cta: ".church-ministry-copy .church-button", section: ".church-ministry-entry", copy: ".church-ministry-copy p:not(.church-ministry-subtitle)" },
  { route: "events", heading: /Life happens together/, cta: ".church-events-invite a", section: ".church-events-bulletin", copy: ".church-intro-description" },
  { route: "messages", heading: /Messages & sermons/, cta: ".church-preaching-link", section: "#recent-sermons", copy: ".church-preaching-copy > p:last-of-type" },
  { route: "watch", heading: /Watch live/i, cta: ".church-live-actions .church-button", section: ".church-live-schedule", copy: ".church-intro-description" },
  { route: "contact", heading: /Let's connect/, cta: "#contact-form button[type=submit]", section: "#contact-form", copy: ".church-intro-description" },
  { route: "giving", heading: /Your generosity makes a difference/, cta: 'a[href="/give"]', section: ".church-giving-card", copy: ".church-intro-description" },
  { route: "building-fund", heading: /Building for Generations/i, cta: ".church-building-hero .church-button", section: ".church-building-impact", copy: ".church-building-lead" },
  { route: "app", heading: /Take Shanah City with you/i, cta: '.church-app-download-hero a[href*="apps.apple.com"]', section: ".church-app-download-features", copy: ".church-app-download-hero > div > div:first-child > p:nth-of-type(2)" },
  { route: "miracle-wall", heading: /God Can Do.*ANYTHING/i, cta: ".miracle-hero-share", section: "#share-request", copy: ".miracle-hero-copy", special: true },
];

const views = [
  { name: "compact-mobile", width: 320, height: 720, theme: "light" },
  { name: "mobile-light", width: 390, height: 844, theme: "light" },
  { name: "mobile-dark", width: 390, height: 844, theme: "dark" },
  { name: "desktop-light", width: 1280, height: 900, theme: "light" },
  { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
];

for (const view of views) {
  test("V4 public interiors — " + view.name, async ({ browser }) => {
    test.setTimeout(420_000);
    const mobile = view.width < 768;
    const folder = path.join(process.cwd(), "test-results", "theme-qa", "public-v4-interiors", view.name);
    mkdirSync(folder, { recursive: true });
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      // The public route has its own layout; do not bypass authentication for any member route.
      await page.setExtraHTTPHeaders({ "x-shanah-public-home": "1" });
      for (const item of pages) {
        await test.step(item.route, async () => {
          const response = await page.goto("/church-site/" + item.route, { waitUntil: "domcontentloaded", timeout: 45_000 });
          expect(response?.ok(), item.route + " HTTP response").toBeTruthy();
          const website = page.locator(".church-website");
          await expect(website).toHaveCount(1);
          await expect(website.locator(".church-home-v4")).toHaveCount(0);
          const title = website.locator("#church-content h1").first();
          await expect(title).toBeVisible({ timeout: 30_000 });
          await expect(title).toHaveText(item.heading);
          await page.evaluate(() => document.fonts.ready);
          const image = website.locator(".church-page-intro > img, .church-preaching-photo img, .church-about > main > header img").first();
          if (await image.count()) {
            await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), {timeout: 20_000}).toBeTruthy();
            await image.evaluate((img: HTMLImageElement) => img.decode());
          }
          const copy = website.locator(item.copy).first();
          await expect(copy).toBeVisible({ timeout: 20_000 });
          const cta = website.locator("#church-content").locator(item.cta).first();
          await expect(cta).toBeVisible({ timeout: 20_000 });
          const scale = await website.evaluate(el => getComputedStyle(el).getPropertyValue("--v4-title").trim());
          if (mobile) {
            expect(scale).toContain("clamp");
            await expect(website.locator(".church-header .church-logo-light")).toHaveCSS("width", "88px");
            await expect(website.locator(".church-header-inner")).toHaveCSS("min-height", "86px");
            await expect(copy).toHaveCSS("font-size", "20px");
            if (!item.special) {
              const size = await title.evaluate(el => ({ size: parseFloat(getComputedStyle(el).fontSize), weight: Number(getComputedStyle(el).fontWeight) }));
              expect(size.size, item.route + " title size").toBeGreaterThanOrEqual(40);
              expect(size.weight, item.route + " title weight").toBeGreaterThanOrEqual(800);
            }
            const height = await cta.boundingBox();
            expect(height?.height ?? 0, item.route + " CTA target").toBeGreaterThanOrEqual(56);
          } else {
            expect(scale).toBe("");
            await expect(website.locator(".church-header .church-logo-light")).toHaveCSS("width", "92px");
          }
          expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), item.route + " horizontal overflow").toBeLessThanOrEqual(2);
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: path.join(folder, item.route + "-top.png") });
          const section = website.locator(item.section).first();
          await expect(section).toBeVisible({ timeout: 20_000 });
          await section.scrollIntoViewIfNeeded();
          await page.screenshot({ path: path.join(folder, item.route + "-content.png"), style: ".church-header, .church-skip { visibility: hidden !important; }" });
          // Verify real public actions and fields without creating records or sending messages.
          if (item.route === "visit") {
            await expect(website.locator(".church-visit-form").getByPlaceholder("First and last name")).toBeVisible();
            await expect(website.locator(".church-visit-form").getByText("Optional SMS updates:", { exact: true })).toBeVisible();
          }
          if (item.route === "contact") await expect(website.locator("#contact-form").getByLabel("Subject *")).toBeEditable();
          if (item.route === "giving") await expect(cta).toHaveAttribute("href", "/give");
          if (item.route === "building-fund") await expect(cta).toHaveAttribute("href", /\/give\?category=building/);
          if (item.route === "miracle-wall") await expect(cta).toHaveAttribute("href", "#share-request");
        });
      }
      // The member route is deliberately not loaded with the visitor header.
      await page.setExtraHTTPHeaders({});
      await page.goto("/about", { waitUntil: "domcontentloaded", timeout: 45_000 });
      await expect(page.locator(".church-website")).toHaveCount(0);
      expect(await page.locator("html").evaluate(el => getComputedStyle(el).getPropertyValue("--v4-title").trim())).toBe("");
    } finally {
      await context.close();
    }
  });
}
