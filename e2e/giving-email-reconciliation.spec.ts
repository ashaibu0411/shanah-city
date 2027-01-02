import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
  const matchingFixture = path.join(E2E_DATA, "giving-email-matching-fixture.txt");
  writeFileSync(matchingFixture, "1");
  writeFileSync(rolesPath, JSON.stringify({ seniorPastorUserId: THEME_QA_LEADER.id }));
  const guest = await browser.newContext();
  const auth = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const headers = { origin: new URL(baseURL!).origin, "x-finance-email-scan": "1" };
    expect((await guest.request.get(api)).status()).toBe(401);
    expect((await guest.request.post(api, { headers, data: { month: "2027-01" } })).status()).toBe(401);
    const searchData = { action: "search-giver", query: "Synthetic Giving" };
    expect((await guest.request.post(api, { headers, data: searchData })).status()).toBe(401);
    for (const user of [E2E_USERS.stranger, THEME_QA_FINANCE_ADMIN, THEME_QA_FINANCE_GUIDE_COUNTER]) {
      expect((await auth.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
      expect((await auth.request.get(api)).status()).toBe(403);
      expect((await auth.request.post(api, { headers, data: { month: "2027-01" } })).status()).toBe(403);
      expect((await auth.request.post(api, { headers, data: searchData })).status()).toBe(403);
    }
    // Reconciliation-only permissions must not expose the Finance donor directory;
    // an explicit preview deny also wins over a Finance read role.
    for (const [user, scanAllowed] of [[E2E_USERS.partnerA, true], [E2E_USERS.partnerB, false]] as const) {
      expect((await auth.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
      const status = await auth.request.get(api);
      expect(status.status()).toBe(200);
      expect((await status.json()).givingEmailAvailability).toMatchObject({ canScan: scanAllowed, canMatch: false });
      expect((await auth.request.post(api, { headers, data: searchData })).status()).toBe(403);
    }
    expect((await auth.request.post("/api/auth", { data: { action: "signin", email: E2E_USERS.counselor.email, password: E2E_USERS.counselor.password } })).ok()).toBeTruthy();
    const officerStatus = await auth.request.get(api);
    expect((await officerStatus.json()).givingEmailAvailability).toMatchObject({ canScan: true, canMatch: true, canRecord: false });
    expect((await auth.request.post(api, { headers, data: { action: "record" } })).status()).toBe(403);
    const officerSearch = await auth.request.post(api, { headers, data: searchData });
    expect(officerSearch.status()).toBe(200);
    const officerResults = await officerSearch.json();
    expect(officerResults.options).toHaveLength(2);
    expect(JSON.stringify(officerResults)).not.toContain("synthetic-giving@example.test");
    expect(JSON.stringify(officerResults)).not.toContain("3035550199");
    expect(JSON.stringify(officerResults)).toContain("Phone ending 0199");
    expect((await auth.request.post("/api/auth", { data: { action: "signin", email: THEME_QA_LEADER.email, password: THEME_QA_LEADER.password } })).ok()).toBeTruthy();
    const status = await auth.request.get(api);
    expect(status.status()).toBe(200); expect(status.headers()["cache-control"]).toContain("no-store");
    const body = await status.json(); expect(body.givingEmailAvailability).toMatchObject({ configured: false, canScan: true, canMatch: true, canRecord: true, startDate: "2027-01-01" });
    expect((await auth.request.post(api, { headers: { ...headers, origin: "https://other.invalid" }, data: { month: "2027-01" } })).status()).toBe(403);
    expect((await auth.request.post(api, { headers, data: { month: "2027-01" } })).status()).toBe(409);
    expect((await auth.request.post(api, { headers: { ...headers, origin: "https://other.invalid" }, data: searchData })).status()).toBe(403);
    expect((await auth.request.post(api, { headers, data: { action: "search-giver", query: "ab" } })).status()).toBe(400);
    expect((await auth.request.post(api, { headers, data: { action: "record", month: "2027-01", amountCents: 3000 } })).status()).toBe(400);
    const allowed = await auth.request.post(api, { headers, data: searchData });
    expect(allowed.status()).toBe(200); expect(allowed.headers()["cache-control"]).toContain("no-store");
    expect(await allowed.json()).toEqual(officerResults);
    const page = await auth.newPage();
    await page.goto(route, { waitUntil: "domcontentloaded" });
    const area = page.getByTestId("giving-email-reconciliation");
    await expect(area.getByText("Not connected — Microsoft authorization required")).toBeVisible();
    await expect(area.getByRole("button", { name: "Scan Outlook" })).toBeDisabled();
    await expect(area.getByText("No scan results yet.", { exact: false })).toBeVisible();
    await page.screenshot({ path: path.join(artifacts, "disconnected-mobile.png"), fullPage: true });
  } finally { rmSync(matchingFixture, { force: true }); writeFileSync(rolesPath, original); await guest.close(); await auth.close(); }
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
      const pageErrors: string[] = [];
      page.on("pageerror", error => { pageErrors.push(error.message); console.log("[giving-email pageerror]", error.message); });
      page.on("console", message => { if (message.type() === "error" || message.type() === "warning") console.log("[giving-email browser]", message.type(), message.text().slice(0, 1800)); });
      page.on("request", request => { if (request.url().includes(api)) scanRequests++; });
      await page.goto(route + "?sample=1", { waitUntil: "domcontentloaded" });
      const area = page.getByTestId("giving-email-reconciliation");
      await expect(page.getByRole("heading", { name: "Giving Reconciliation", exact: true })).toBeVisible();
      await expect(area.getByText("Synthetic preview — no mailbox access")).toBeVisible();
      await expect(area.getByText("4 candidates")).toBeVisible();
      const dismissSample = page.getByRole("button", { name: "Dismiss", exact: true });
      if (await dismissSample.isVisible()) await dismissSample.click();
      await expect(area.getByText("$30.00", { exact: true })).toBeVisible();
      await expect(area.getByText("$0.93", { exact: true })).toBeVisible();
      await expect(area.getByText("Needs confirmation", { exact: true })).toHaveCount(2);
      await expect(area.getByText("$200.00", { exact: true })).toBeVisible();
      await expect(area.getByRole("button", { name: /record|post|approve/i })).toHaveCount(0);
      const rows = area.locator(".fin-email-row");
      await expect(rows).toHaveCount(4);
      const likely = rows.nth(0);
      const ambiguous = rows.nth(1);
      const unmatched = rows.nth(2);
      const duplicate = rows.nth(3);
      await expect(likely.getByText("Likely match", { exact: true })).toBeVisible();
      await expect(ambiguous.getByText("Needs review", { exact: true })).toBeVisible();
      await expect(ambiguous.getByRole("button", { name: /^Select Sample Building Fund Donor/ })).toHaveCount(2);
      await expect(ambiguous.getByTestId("duplicate-preview")).toContainText("Possible existing contribution");
      await expect(unmatched.getByText("Unmatched", { exact: true })).toBeVisible();
      await expect(duplicate.getByTestId("duplicate-preview")).toContainText("Existing payment reference");
      await expect(duplicate.getByRole("button")).toHaveCount(0);
      await expect(page.locator("html")).toHaveClass(view.theme === "dark" ? /dark/ : /^(?!.*\bdark\b).*$/);
      expect(await area.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(artifacts, view.name + "-top.png") });
      await ambiguous.scrollIntoViewIfNeeded();
      await ambiguous.screenshot({ path: path.join(artifacts, view.name + "-results.png") });
      await expect(likely.getByText("Automatically matched: Sample Offering Giver")).toBeVisible();
      const confirm = likely.getByTestId("email-confirmation");
      await expect(confirm.getByRole("button", { name: "Preview confirmation" })).toBeDisabled();
      await confirm.getByLabel("Actual payment date").fill("2027-01-03");
      await confirm.getByLabel("Giving fund").selectOption("offering");
      await confirm.getByLabel("I verified the completed payment", { exact: false }).check();
      await expect(confirm.getByRole("button", { name: "Preview confirmation" })).toBeDisabled();
      await confirm.getByLabel("I independently confirmed", { exact: false }).check();
      await confirm.getByRole("button", { name: "Preview confirmation" }).click();
      await expect(confirm.getByText("Sample confirmation ready. No gift or thank-you was created.")).toBeVisible();
      await confirm.getByRole("heading", { name: "Confirm payment" }).evaluate(el => el.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: path.join(artifacts, view.name + "-confirmation-top.png") });
      await confirm.getByRole("button", { name: "Preview confirmation" }).evaluate(el => el.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: path.join(artifacts, view.name + "-confirmation.png") });
      await expect(ambiguous.getByTestId("email-confirmation")).toHaveCount(0);
      await expect(likely.getByText("Not saved or recorded.")).toBeVisible();
      await likely.getByRole("button", { name: "Change giver" }).click();
      await expect(likely.getByRole("button", { name: /^Select Sample Offering Giver/ })).toBeVisible();
      await unmatched.getByRole("button", { name: "Find another giver" }).click();
      const search = unmatched.getByRole("searchbox");
      await search.fill("ab");
      await expect(unmatched.getByRole("button", { name: "Search", exact: true })).toBeDisabled();
      await search.fill("Sample Guest");
      await unmatched.getByRole("button", { name: "Search", exact: true }).click();
      await expect(unmatched.getByText("Sample Guest Contributor", { exact: true })).toBeVisible();
      expect(await area.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await unmatched.getByTestId("giver-match").screenshot({ path: path.join(artifacts, view.name + "-search.png") });
      await unmatched.getByRole("button", { name: /^Select Sample Guest Contributor/ }).click();
      await expect(unmatched.getByText("Selected for confirmation: Sample Guest Contributor")).toBeVisible();
      await unmatched.getByTestId("giver-match").screenshot({ path: path.join(artifacts, view.name + "-selected.png") });
      await duplicate.getByTestId("giver-match").screenshot({ path: path.join(artifacts, view.name + "-duplicate.png") });
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(area.getByText("4 candidates")).toBeVisible();
      await expect(area.getByText("Selected for confirmation", { exact: false })).toHaveCount(0);
      await expect(area.getByText("Automatically matched: Sample Offering Giver")).toBeVisible();
      expect(scanRequests).toBe(0);
      expect(pageErrors).toEqual([]);
    } finally { await context.close(); }
  });
}
