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

        await test.step("Provider category mismatch is visible without sending", async () => {
          await page.goto("/admin/communications?section=templates&sample=1", { waitUntil: "domcontentloaded" });
          const filter = page.getByLabel(/^Filter WhatsApp templates/);
          await expect(page.getByRole("button", { name: /First-time visitor welcome/ })).toBeVisible({ timeout: 30_000 });
          await filter.selectOption("category_review");
          await expect(filter).toHaveValue("category_review");
          await expect(page.getByRole("button", { name: /Contribution acknowledgment/ })).toHaveCount(0);
          await page.getByRole("button", { name: /Important notification reminder/ }).click();
          await expect(page.getByText("Intended category", { exact: true })).toBeVisible();
          await expect(page.getByText("Provider category", { exact: true })).toBeVisible();
          await expect(page.locator(".wa-detail-body").getByText("Marketing", { exact: true })).toBeVisible();
          await expect(page.getByText(/Meta classifies this template differently/)).toBeVisible();
          await expect(page.getByText(/WhatsApp Marketing templates cannot be delivered to U.S. recipients/)).toBeVisible();
          await expect(page.getByRole("button", { name: "Workflow stays off", exact: true })).toBeDisabled();
          await page.getByRole("button", { name: "Controlled test", exact: true }).click();
          await expect(page.getByText("Marketing templates cannot be delivered to U.S. recipients. Do not send this test.", { exact: true })).toBeVisible();
          await expect(page.getByRole("button", { name: "Send controlled test", exact: true })).toBeDisabled();
          expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
          await page.screenshot({ path: path.join(artifact, `${view.name}-category-mismatch.png`), fullPage: true, timeout: 20_000 });
        });
        await test.step("Leadership and Kids replacements are review-only drafts", async () => {
          // The mismatch screen links to a separate version instead of rewriting the original.
          await page.getByRole("button", { name: "View prepared replacement", exact: true }).click();
          const detail = page.locator(".tmpl-detail");
          await expect(detail.getByText("Leadership notice acknowledgment reminder", { exact: true })).toBeVisible();
          await expect(detail.getByText("Not yet verified", { exact: true })).toBeVisible();
          await expect(detail.getByText("Prepared for review only.", { exact: false })).toBeVisible();
          await expect(detail.getByRole("button", { name: "Submit Utility for approval", exact: true })).toBeDisabled();
          const authorization = detail.getByRole("checkbox", { name: /I authorize this exact Utility draft/ });
          await expect(authorization).not.toBeChecked();
          await authorization.check();
          // Sample mode can demonstrate confirmation but never submit a provider request.
          await expect(detail.getByRole("button", { name: "Submit Utility for approval", exact: true })).toBeDisabled();
          await authorization.uncheck();
          await expect(detail.getByRole("button", { name: "Controlled test", exact: true })).toBeDisabled();
          await expect(detail.getByRole("button", { name: "Workflow stays off", exact: true })).toBeDisabled();
          // The label wraps the textarea; use the unique field in this detail pane.
          await expect(detail.locator("textarea")).toHaveCount(1);
          await expect(detail.locator("textarea")).toHaveValue(/Your requested reminder for leadership notice/);
          await expect(detail.locator("textarea")).toBeDisabled();
          await detail.getByText("Prepared for review only.", { exact: false }).scrollIntoViewIfNeeded();
          expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
          await page.screenshot({ path: path.join(artifact, `${view.name}-leadership-replacement.png`), fullPage: true, timeout: 20_000 });

          await page.goto("/admin/communications?section=templates&sample=1", { waitUntil: "domcontentloaded" });
          const filter = page.getByLabel(/^Filter WhatsApp templates/);
          await expect(page.getByRole("button", { name: /First-time visitor welcome/ })).toBeVisible({ timeout: 30_000 });
          await filter.selectOption("rejected");
          await page.getByRole("button", { name: /^Check-in confirmation Utility Rejected/ }).click();
          await page.getByRole("button", { name: "View prepared replacement", exact: true }).click();
          await expect(detail.getByText("Check-in confirmation, version 3", { exact: true })).toBeVisible();
          await expect(detail.getByText("Not yet verified", { exact: true })).toBeVisible();
          await expect(detail.locator("textarea")).toHaveCount(1);
          await expect(detail.locator("textarea")).toHaveValue(/Your check-in for today's service is confirmed/);
          await expect(detail.getByRole("button", { name: "Submit Utility for approval", exact: true })).toBeDisabled();
          await expect(detail.getByRole("button", { name: "Controlled test", exact: true })).toBeDisabled();
          await expect(detail.getByRole("button", { name: "Workflow stays off", exact: true })).toBeDisabled();
          await detail.getByText("Prepared for review only.", { exact: false }).scrollIntoViewIfNeeded();
          expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
          await page.screenshot({ path: path.join(artifact, `${view.name}-kids-replacement.png`), fullPage: true, timeout: 20_000 });

          await page.goto("/admin/communications?section=templates&sample=1", { waitUntil: "domcontentloaded" });
          await expect(page.getByRole("button", { name: /First-time visitor welcome/ })).toBeVisible({ timeout: 30_000 });
          await page.getByLabel(/^Filter WhatsApp templates/).selectOption("rejected");
          await page.getByRole("button", { name: /^Ready for pickup Utility Rejected/ }).click();
          await page.getByRole("button", { name: "View approved replacement", exact: true }).click();
          await expect(detail.getByText("Ready for pickup, version 2", { exact: true })).toBeVisible();
          await expect(detail.getByRole("button", { name: "Workflow stays off", exact: true })).toBeDisabled();
        });
        expect(posts).toEqual([]);
      } finally { await context.close(); }
    });
  }
});
