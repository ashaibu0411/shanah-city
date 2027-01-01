import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { E2E_DATA, E2E_USERS } from "./helpers/e2e-isolated-data";
import { THEME_QA_FINANCE_ADMIN, THEME_QA_FINANCE_GUIDE_COUNTER, THEME_QA_LEADER } from "../scripts/e2e-theme-qa-setup";
const route = "/finance/giving-reconciliation";
const api = "/api/finance/giving-reconciliation";
const artifacts = path.join(process.cwd(), "test-results", "theme-qa", "giving-email");
mkdirSync(artifacts, { recursive: true });

test("Finance authorization, disconnected guard and no ledger access", async ({ browser, baseURL }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Synthetic isolated fixture only");
  test.setTimeout(180_000);
  const rolesPath = path.join(E2E_DATA, "pastoral-roles.json");
  const original = readFileSync(rolesPath);
  writeFileSync(rolesPath, JSON.stringify({ seniorPastorUserId: THEME_QA_LEADER.id }));
  const guest = await browser.newContext();
  const auth = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const headers = { origin: new URL(baseURL!).origin, "x-finance-email-scan": "1" };
    expect((await guest.request.get(api)).status()).toBe(401);
    expect((await guest.request.post(api, { headers, data: { month: "2027-01" } })).status()).toBe(401);
    for (const user of [E2E_USERS.stranger, THEME_QA_FINANCE_ADMIN, THEME_QA_FINANCE_GUIDE_COUNTER]) {
      expect((await auth.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
      expect((await auth.request.get(api)).status()).toBe(403);
      expect((await auth.request.post(api, { headers, data: { month: "2027-01" } })).status()).toBe(403);
    }
    expect((await auth.request.post("/api/auth", { data: { action: "signin", email: THEME_QA_LEADER.email, password: THEME_QA_LEADER.password } })).ok()).toBeTruthy();
    const status = await auth.request.get(api);
    expect(status.status()).toBe(200); expect(status.headers()["cache-control"]).toContain("no-store");
    const body = await status.json(); expect(body.givingEmailAvailability).toMatchObject({ configured: false, canScan: true, startDate: "2027-01-01" });
    expect((await auth.request.post(api, { headers: { ...headers, origin: "https://other.invalid" }, data: { month: "2027-01" } })).status()).toBe(403);
    expect((await auth.request.post(api, { headers, data: { month: "2027-01" } })).status()).toBe(409);
    const page = await auth.newPage();
    await page.goto(route, { waitUntil: "domcontentloaded" });
    const area = page.getByTestId("giving-email-reconciliation");
    await expect(area.getByText("Not connected — Microsoft authorization required")).toBeVisible();
    await expect(area.getByRole("button", { name: "Scan Outlook" })).toBeDisabled();
    await expect(area.getByText("No scan results yet.", { exact: false })).toBeVisible();
    await page.screenshot({ path: path.join(artifacts, "disconnected-mobile.png"), fullPage: true });
  } finally { writeFileSync(rolesPath, original); await guest.close(); await auth.close(); }
});

for (const view of [
  { name: "compact-light", width: 320, height: 720, theme: "light" },
  { name: "mobile-light", width: 390, height: 844, theme: "light" },
  { name: "mobile-dark", width: 390, height: 844, theme: "dark" },
  { name: "desktop-light", width: 1280, height: 900, theme: "light" },
  { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
]) {
  test("Giving email sample responsive " + view.name, async ({ browser }) => {
    test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Synthetic isolated fixture only");
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      let scanRequests = 0;
      page.on("request", request => { if (request.url().includes(api)) scanRequests++; });
      await page.goto(route + "?sample=1", { waitUntil: "domcontentloaded" });
      const area = page.getByTestId("giving-email-reconciliation");
      await expect(page.getByRole("heading", { name: "Giving Reconciliation", exact: true })).toBeVisible();
      await expect(area.getByText("Synthetic preview — no mailbox access")).toBeVisible();
      await expect(area.getByText("2 candidates")).toBeVisible();
      await expect(area.getByText("$30.00", { exact: true })).toBeVisible();
      await expect(area.getByText("$0.93", { exact: true })).toBeVisible();
      await expect(area.getByText("Needs confirmation", { exact: true })).toBeVisible();
      await expect(area.getByText("$200.00", { exact: true })).toBeVisible();
      await expect(area.getByRole("button")).toHaveCount(0);
      await expect(page.locator("html")).toHaveClass(view.theme === "dark" ? /dark/ : /^(?!.*\bdark\b).*$/);
      expect(await area.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(artifacts, view.name + "-top.png"), fullPage: true });
      await area.getByText("$200.00", { exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(artifacts, view.name + "-results.png"), fullPage: true });
      expect(scanRequests).toBe(0);
    } finally { await context.close(); }
  });
}
