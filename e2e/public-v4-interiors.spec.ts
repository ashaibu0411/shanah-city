import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Locator } from "@playwright/test";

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

// Check actual rendered color against the nearest opaque surface. These selected
// elements are on solid paper/hero surfaces, not on photographic backgrounds.
async function expectReadable(locator: Locator) {
  await expect(locator).toBeVisible();
  const ratio = await locator.evaluate(el => {
    const rgb = (color: string) => (color.match(/[0-9.]+/g) ?? []).map(Number);
    const style = getComputedStyle(el);
    const foreground = rgb(style.color);
    let background: number[] = [];
    for (let node: Element | null = el; node; node = node.parentElement) {
      const candidate = rgb(getComputedStyle(node).backgroundColor);
      if (candidate.length === 3 || candidate[3] === 1) {
        background = candidate;
        break;
      }
    }
    if (foreground.length < 3 || background.length < 3) return 0;
    const luminance = (color: number[]) => color.slice(0, 3).reduce((sum, channel, index) => {
      const v = channel / 255;
      return sum + [0.2126, 0.7152, 0.0722][index] * (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    }, 0);
    const [a, b] = [luminance(foreground), luminance(background)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
  expect(ratio, "Rendered text contrast (minimum 4.5:1)").toBeGreaterThanOrEqual(4.5);
}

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
      // Read-only synthetic bulletin data: test populated and empty states even
      // when CI has no production database, without creating real announcements.
      await page.route("**/api/weekly-announcements?offset=*", async route => {
        const next = new URL(route.request().url()).searchParams.get("offset") === "1";
        await route.fulfill({ json: {
          weekStart: next ? "2027-01-04" : "2026-12-28",
          weekEnd: next ? "2027-01-10" : "2027-01-03",
          canManage: false,
          bulletin: next ? null : { title: "Sample weekly bulletin", body: "[Service;2027-01-03;10:00 AM] Family service: All ages worship together.", published: true },
          events: next ? [] : [{ id: "qa-sample", title: "Sample service", date: "2027-01-03", time: "10:00 AM", location: "Shanah City" }],
          cards: next ? [] : [{ id: "qa-card", eventId: null, title: "Sample announcement", body: "Website contrast test only.", flyerUrl: "", flyerOverride: false, pinned: true, status: "published" }],
        } });
      });
      await test.step("homepage date cards and headline formatting", async () => {
        const response = await page.goto("/church-site", { waitUntil: "domcontentloaded", timeout: 45_000 });
        expect(response?.ok()).toBeTruthy();
        const home = page.locator(".church-home-v4");
        await expect(home).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/\bdark\b/);
        const story = home.locator("h2.church-home-story-title");
        const campaign = home.locator("h2#building-feature-title");
        await expect(story).toHaveText("Our church, our story");
        await expect(campaign).toHaveText("A permanent home. A future for generations.");
        const titles = [
          { name: "story", title: story, parts: ["Our church,", "our story"] },
          { name: "expansion", title: campaign, parts: ["A permanent home.", "A future for", "generations."] },
        ] as const;
        async function verifyEditorialHeadings(suffix = "") {
          for (const { name, title, parts } of titles) {
            await expectReadable(title);
            await expect(title).toHaveCSS("font-weight", "850");
            await expect(title).toHaveCSS("text-transform", "uppercase");
            expect(await title.evaluate(el => getComputedStyle(el).fontFamily)).toBe(await home.evaluate(el => getComputedStyle(el).fontFamily));
            await expect(title.locator("span")).toHaveText([...parts]);
            for (const part of await title.locator("span").all()) {
              await expect(part).toHaveCSS("display", "block");
              const measurements = await part.evaluate(el => {
                const range = document.createRange();
                range.selectNodeContents(el);
                const rects = [...range.getClientRects()].filter(rect => rect.width > 0);
                return { lines: new Set(rects.map(rect => Math.round(rect.top))).size, overflow: el.scrollWidth - el.clientWidth };
              });
              expect(measurements.lines, name + " must keep each phrase on a single line").toBe(1);
              expect(measurements.overflow, name + " text must fit").toBeLessThanOrEqual(1);
            }
            await title.scrollIntoViewIfNeeded();
            await title.screenshot({ path: path.join(folder, "home-" + name + "-heading" + suffix + ".png"), style: ".church-header { visibility: hidden !important; }" });
          }
        }
        await verifyEditorialHeadings();
        if (view.name === "mobile-light") {
          for (const width of [375, 430]) {
            await page.setViewportSize({ width, height: view.height });
            await verifyEditorialHeadings("-" + width);
            expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
          }
          await page.setViewportSize({ width: view.width, height: view.height });
        }
        // Exercise the public WhatsApp share handoff without contacting WhatsApp or sending a message.
        const challenge = home.locator(".church-building-challenge");
        const share = challenge.getByRole("link", { name: "Share on WhatsApp", exact: true });
        await expect(share).toHaveCount(1);
        await expectReadable(share);
        await expect(share).toHaveCSS("background-color", "rgb(8, 120, 63)");
        expect((await share.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(mobile ? 56 : 48);
        await expect(challenge.getByRole("link", { name: "Give $100", exact: true })).toHaveAttribute("href", "/give?category=building&amount=100");
        await expect(challenge.getByRole("link", { name: "Give another amount", exact: true })).toHaveAttribute("href", "/give?category=building");
        await expect(share).toHaveAttribute("target", "_blank");
        await expect(share).toHaveAttribute("rel", "noopener noreferrer");
        const shareUrl = new URL((await share.getAttribute("href"))!);
        expect(shareUrl.origin).toBe("https://wa.me");
        expect(shareUrl.pathname).toBe("/");
        expect([...shareUrl.searchParams.keys()]).toEqual(["text"]);
        expect(shareUrl.searchParams.get("text")).toBe("Help us build a permanent home for Shanah City Church in Aurora, Colorado!\n\nWe are believing God for $1 million to create a space for worship, families, children and future generations. Together, 10,000 gifts of $100 can make this vision possible.\n\nGive, pray or share our vision.\n\nhttps://shanahcity.org/building-fund");
        await challenge.locator(".church-actions").scrollIntoViewIfNeeded();
        await challenge.locator(".church-actions").screenshot({ path: path.join(folder, "home-building-share.png"), style: ".church-header { visibility: hidden !important; }" });
        await context.route("https://wa.me/**", route => route.fulfill({ contentType: "text/html", body: "<html><body>Isolated share handoff test</body></html>" }));
        const [shareTab] = await Promise.all([context.waitForEvent("page"), share.click()]);
        await shareTab.waitForURL(shareUrl.href);
        await expect(shareTab.getByText("Isolated share handoff test")).toBeVisible();
        await shareTab.close();
        await context.unroute("https://wa.me/**");
        await expect(home).toBeVisible();
        for (const tile of await home.locator(".church-event-date-tile").all()) {
          await expect(tile).toHaveCSS("background-color", "rgb(12, 29, 56)");
          await expect(tile.locator("img")).toHaveCount(0);
          const date = new Date((await tile.getAttribute("datetime")) + "T12:00:00Z");
          await expect(tile.locator(".church-event-date-day")).toHaveText(String(date.getUTCDate()));
          await expect(tile.locator(".church-event-date-month")).toHaveText(date.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }));
          await expect(tile.locator(".church-event-date-weekday")).toHaveText(date.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }));
          await expectReadable(tile.locator(".church-event-date-day"));
        }
        if (process.env.PUBLIC_V4_HOME_FIXTURE === "1") {
          const dateCard = home.locator(".church-event-card").filter({ hasText: "QA date-only gathering" });
          await expect(dateCard.locator(".church-event-date-tile")).toHaveCount(1);
          await expect(dateCard.getByRole("link", { name: "QA date-only gathering" })).toHaveAttribute("href", "/calendar?event=qa-home-date");
          await expect(dateCard.locator("img")).toHaveCount(0);
          await dateCard.scrollIntoViewIfNeeded();
          await dateCard.screenshot({ path: path.join(folder, "home-date-card.png"), style: ".church-header { visibility: hidden !important; }" });
          const flyerCard = home.locator(".church-event-card").filter({ hasText: "QA gathering with flyer" });
          await expect(flyerCard.locator(".church-card-photo-flyer img")).toHaveCount(1);
          await expect(flyerCard.locator(".church-event-date-tile")).toHaveCount(0);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      });
      for (const item of pages) {
        await test.step(item.route, async () => {
          const response = await page.goto("/church-site/" + item.route, { waitUntil: "domcontentloaded", timeout: 45_000 });
          expect(response?.ok(), item.route + " HTTP response").toBeTruthy();
          const website = page.locator(".church-website");
          await expect(website).toHaveCount(1);
          await expect(website.locator(".church-home-v4")).toHaveCount(0);
          if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/\bdark\b/);
          else await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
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
          if (item.route === "events") {
            const bulletin = website.locator("#weekly-announcements");
            for (const label of ["Church bulletin", "Coming up this week", "Sample weekly bulletin", "Sample service", "Sample announcement", "Website contrast test only."]) {
              await expectReadable(bulletin.getByText(label, { exact: true }));
            }
            await expectReadable(bulletin.getByText(/^Service · .*Jan 3.*10:00 AM$/));
            await expectReadable(bulletin.getByRole("link", { name: /View full calendar/ }));
            await bulletin.getByRole("button", { name: "Next week" }).click();
            await expectReadable(bulletin.getByText(/No additional events are listed/));
            await expectReadable(bulletin.getByText(/No weekly bulletin has been published/));
            await bulletin.getByRole("button", { name: "This week" }).click();
            await expect(bulletin.getByText("Sample service", { exact: true })).toBeVisible();
          }
          if (item.route === "app") {
            await expectReadable(website.getByRole("heading", { name: "Church goes beyond Sunday." }));
            await expectReadable(website.getByText("Scan to download", { exact: true }));
          }
          if (item.route === "miracle-wall") {
            const firstName = website.locator("#share-request .miracle-field input").first();
            const prayer = website.locator("#share-request .miracle-field textarea").first();
            for (const field of [firstName, prayer]) {
              await expect(field).toBeEditable();
              await expect(field).toHaveCSS("background-color", "rgb(255, 255, 255)");
              await field.fill("Contrast test");
              await expectReadable(field);
              await field.clear();
            }
          }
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
