import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const artifacts = path.join(process.cwd(), "test-results", "theme-qa", "featured");
mkdirSync(artifacts, { recursive: true });

for (const view of [
  { name: "compact-light", width: 320, height: 720, theme: "light" },
  { name: "mobile-light", width: 390, height: 844, theme: "light" },
  { name: "mobile-dark", width: 390, height: 844, theme: "dark" },
  { name: "desktop-light", width: 1280, height: 900, theme: "light" },
  { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
]) {
  test("Featured campaign " + view.name, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      // Read-only verification: never activate either external share link or a giving action.
      await page.goto("/featured", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Featured", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: /Going home\./i })).toBeVisible();
      const campaign = page.getByRole("article", { name: /Going home/i });
      await expect(campaign).toContainText("10,000");
      await expect(campaign).toContainText("$1,000,000");
      await expect(campaign.getByRole("link", { name: "Give $100", exact: false })).toHaveAttribute("href", "/give?category=building&amount=100");
      await expect(campaign.getByRole("link", { name: "Give another amount" })).toHaveAttribute("href", "/give?category=building");
      const whatsapp = page.getByRole("link", { name: "Share on WhatsApp", exact: false });
      const sms = page.getByRole("link", { name: "Share by text message", exact: false });
      const whatsappUrl = new URL((await whatsapp.getAttribute("href"))!);
      expect(whatsappUrl.origin + whatsappUrl.pathname).toBe("https://wa.me/");
      expect(whatsappUrl.searchParams.get("text")).toContain("https://shanahcity.org/building-fund");
      const smsUrl = (await sms.getAttribute("href"))!;
      expect(smsUrl).toMatch(/^sms:[?&]body=/);
      expect(decodeURIComponent(smsUrl.split("body=")[1])).toBe(whatsappUrl.searchParams.get("text"));
      await expect(page.getByText("Nothing is sent automatically.", { exact: false })).toBeVisible();
      const img = campaign.locator("img");
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBeTruthy();
      await page.evaluate(() => document.fonts.ready);
      // The building fills the poster and is not a tiny decorative thumbnail.
      const photoBox = await img.boundingBox();
      expect(photoBox?.width ?? 0).toBeGreaterThanOrEqual(view.width < 768 ? view.width * .8 : 260);
      expect(photoBox?.height ?? 0).toBeGreaterThanOrEqual(160);
      await expect(campaign.getByText("Vision rendering of our proposed future home.")).toBeVisible();
      const posterTitle = campaign.getByRole("heading", { name: /Going home/i });
      const posterStyle = await posterTitle.evaluate(el => {
        const parent = el.parentElement!.parentElement!;
        return { size: parseFloat(getComputedStyle(el).fontSize), ink: getComputedStyle(el).color, background: getComputedStyle(parent).backgroundColor };
      });
      expect(posterStyle.size).toBeGreaterThanOrEqual(40);
      expect(posterStyle.ink).toBe("rgb(248, 247, 244)");
      expect(posterStyle.background).toBe("rgb(16, 38, 74)");
      const project = campaign.getByRole("heading", { name: /\$100 giving project/i });
      const amountStyle = await project.evaluate(el => parseFloat(getComputedStyle(el.querySelector("span")!).fontSize));
      expect(amountStyle).toBeGreaterThanOrEqual(60);
      const giftButton = campaign.getByRole("link", { name: "Give $100", exact: false });
      await expect(giftButton).toHaveCSS("background-color", "rgb(16, 38, 74)");
      await expect(giftButton).toHaveCSS("color", "rgb(248, 247, 244)");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      if (view.width < 768) {
        const nav = page.getByRole("navigation", { name: "Primary", exact: true });
        await expect(nav.getByRole("link", { name: "Featured" })).toHaveAttribute("aria-current", "page");
        for (const name of ["Home", "Devotions", "Media"]) {
          await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
        }
        await expect(nav.getByRole("button", { name: "Open more navigation options" })).toBeVisible();
        const dock = await nav.boundingBox();
        for (const item of await nav.locator("a, button").all()) {
          const box = await item.boundingBox();
          expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
          expect(box!.y + box!.height).toBeLessThanOrEqual(dock!.y + dock!.height + 2);
        }
      }
      await page.screenshot({ path: path.join(artifacts, view.name + ".png"), fullPage: true });
      await page.getByText("Preview the invitation").click();
      await expect(page.getByText(whatsappUrl.searchParams.get("text")!, { exact: true })).toBeVisible();
    } finally {
      await context.close();
    }
  });
}
