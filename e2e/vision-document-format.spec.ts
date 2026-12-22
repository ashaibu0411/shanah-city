import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { THEME_QA_LEADER } from "../scripts/e2e-theme-qa-setup";
import { E2E_USERS } from "./helpers/e2e-isolated-data";
import { VISION_2027_DRAFTS } from "../src/lib/vision-2027-drafts";

test("private Vision document formats inline dates and paragraphs at phone and desktop widths", async ({ browser }) => {
  test.setTimeout(300_000);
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
      // The isolated Next server may restart under CI memory pressure. Re-establish
      // the session and require a real authorized fixture response before intercepting.
      let fixture: Awaited<ReturnType<typeof page.request.get>> | undefined;
      let lastStatus = "no response";
      for (let attempt = 1; attempt <= 4; attempt++) {
        try {
          const login = await page.request.post("/api/auth", {
            data: { action: "signin", email: THEME_QA_LEADER.email, password: THEME_QA_LEADER.password },
            timeout: 15_000,
          });
          lastStatus = "login " + login.status();
          if (login.ok()) {
            const candidate = await page.request.get("/api/vision/plans?planId=theme-qa-vision-a", { timeout: 15_000 });
            lastStatus = "fixture " + candidate.status();
            if (candidate.ok()) { fixture = candidate; break; }
          }
        } catch { lastStatus = "isolated server not ready"; }
        if (attempt < 4) await new Promise(resolve => setTimeout(resolve, 500 * attempt));
      }
      if (!fixture) throw new Error("Could not obtain authenticated isolated Vision fixture: " + lastStatus);
      expect(fixture.status()).toBe(200);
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
      await expect(reader.getByRole("button", { name: "Suggest a change for May", exact: true })).toHaveCount(0);
      if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      await expect.poll(() => months.evaluate(el => el.getBoundingClientRect().top - el.previousElementSibling!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(12);
      await expect.poll(() => months.getByRole("listitem").nth(1).evaluate(el => el.getBoundingClientRect().top - el.previousElementSibling!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(8);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.evaluate(() => document.fonts.ready);
      await months.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(artifacts, view.name + ".png") });
      await page.getByRole("button", { name: "Show section feedback tools" }).click();
      await expect(reader.getByRole("button", { name: "Suggest a change for May", exact: true })).toHaveCount(1);
    } finally { await context.close(); }
  }
});


test("invited Power Couples reviewer reads the complete document and submits one review", async ({ browser }) => {
  test.setTimeout(180_000);
  const id = "theme-qa-vision-couples";
  const url = "/leadership/vision/" + id;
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
      const page = await context.newPage();
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const user = E2E_USERS.partnerA;
      expect((await page.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
      const detail = await page.request.get("/api/vision/plans?planId=" + id);
      expect(detail.status()).toBe(200);
      const data = await detail.json();
      expect(data.plan.ministryKey).toBe("power-couples");
      expect(data.plan.assignments).toHaveLength(1);
      const writes: Record<string, unknown>[] = [];
      let submitted = false;
      await page.route("**/api/vision/plans*", async route => {
        if (route.request().method() === "PATCH") {
          const payload = route.request().postDataJSON();
          writes.push(payload);
          if (payload.action === "submit") submitted = true;
          return route.fulfill({ json: { assignment: {} } });
        }
        if (submitted && new URL(route.request().url()).searchParams.get("planId") === id) {
          return route.fulfill({ json: { ...data, plan: { ...data.plan, assignments: [{ ...data.plan.assignments[0], status: "submitted", acknowledgedAt: "2026-12-20T00:00:00Z", submittedAt: "2026-12-20T00:00:00Z", proposal: writes.find(w => w.action === "submit")?.proposal }] } } });
        }
        return route.continue();
      });
      await page.goto(url, { waitUntil: "domcontentloaded" });
      const article = page.locator("#vision-direction article");
      await expect(article).toContainText("Synthetic Couples direction");
      await expect(article).toContainText("Synthetic final paragraph");
      await expect(article.getByRole("button")).toHaveCount(0);
      const review = page.getByRole("region", { name: "Complete vision review" });
      await expect(review).toBeVisible();
      expect(await review.evaluate(el => Boolean((document.querySelector("#vision-direction")?.compareDocumentPosition(el) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING))).toBeTruthy();
      await expect(page.getByRole("navigation", { name: "Vision document views" })).toBeVisible();
      const body = "Gatherings: Suggest a discussion format.\n\nRetreat: Confirm resources first.";
      await review.getByLabel("Your suggestions and recommendations").fill(body);
      await review.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(artifacts, view.name + "-complete-review.png") });
      const submit = review.getByRole("button", { name: "I have read and submit review" });
      await submit.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(artifacts, view.name + "-complete-review-submit.png") });
      await submit.click();
      await expect(review.getByText(/Review submitted\./)).toBeVisible();
      expect(writes.map(w => w.action)).toEqual(["acknowledge", "submit"]);
      expect(writes[1]).toMatchObject({ planId: id, proposal: body });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    } finally { await context.close(); }
  }
  const outsider = await browser.newContext();
  try {
    const page = await outsider.newPage();
    const user = E2E_USERS.partnerB;
    expect((await page.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
    expect((await page.request.get("/api/vision/plans?planId=" + id)).status()).toBe(403);
    await page.goto(url);
    await expect(page.getByText("This proposal is available only to invited leaders.")).toBeVisible();
    await expect(page.getByText(user.email, { exact: true })).toBeVisible();
    await expect(page.getByText("Synthetic Couples direction")).toHaveCount(0);
  } finally { await outsider.close(); }
});
