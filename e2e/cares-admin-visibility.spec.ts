import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { E2E_DATA, E2E_USERS } from "./helpers/e2e-isolated-data";
import { THEME_QA_FINANCE_ADMIN, THEME_QA_LEADER, THEME_QA_WORKSPACE_LEADER } from "../scripts/e2e-theme-qa-setup";

const caresId = "group-shanah-cares";
const privateRegressionId = "group-private-regression";
const groupsPath = path.join(E2E_DATA, "groups.json");
const rolesPath = path.join(E2E_DATA, "pastoral-roles.json");

test("Shanah Cares oversight persists after joining and protects private member management", async ({ browser }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Isolated synthetic fixtures only");
  test.setTimeout(300_000);

  const originalGroups = readFileSync(groupsPath);
  const originalRoles = readFileSync(rolesPath);
  const groups = JSON.parse(originalGroups.toString("utf8")) as Array<Record<string, unknown>>;
  if (!groups.some(group => group.id === caresId)) {
    groups.push({
      id: caresId,
      name: "Shanah Cares",
      description: "Private outreach volunteer team for community compassion, practical support and anonymous impact reporting.",
      category: "ministry",
      createdBy: "system",
      creatorName: "System",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      visibility: "private",
      memberIds: [],
      adminIds: [],
      assistantAdminIds: [],
      requiresApproval: true,
      isSystem: true,
      signupVisible: false,
    });
  } else {
    const cares = groups.find(group => group.id === caresId)!;
    cares.memberIds = [];
    cares.adminIds = [];
    cares.assistantAdminIds = [];
    cares.visibility = "private";
    cares.requiresApproval = true;
    cares.signupVisible = false;
    cares.isSystem = true;
    cares.category = "ministry";
  }
  groups.push({
    id: privateRegressionId,
    name: "Private Regression Group",
    description: "Synthetic private group used only to confirm existing restrictions.",
    category: "other",
    createdBy: "system",
    creatorName: "System",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    visibility: "private",
    memberIds: [],
    adminIds: [],
    requiresApproval: true,
    signupVisible: false,
  });
  writeFileSync(groupsPath, JSON.stringify(groups, null, 2));
  writeFileSync(rolesPath, JSON.stringify({ seniorPastorUserId: THEME_QA_LEADER.id, associatePastorUserId: THEME_QA_WORKSPACE_LEADER.id }));

  const guest = await browser.newContext();
  const member = await browser.newContext();
  const leader = await browser.newContext();
  const admin = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const pastor = await browser.newContext({ viewport: { width: 1280, height: 900 } });

  async function signIn(context: typeof member, user: { email: string; password: string }) {
    expect((await context.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
  }

  try {
    expect((await guest.request.get("/api/groups?id=" + caresId)).status()).toBe(404);
    expect((await guest.request.get("/api/groups?id=" + caresId + "&memberSearch=1&q=E")).status()).toBe(401);
    const guestPage = await guest.newPage();
    await guestPage.goto("/groups/" + caresId, { waitUntil: "domcontentloaded" });
    await expect(guestPage.getByRole("button", { name: "Open Manage" })).toHaveCount(0);
    await expect(guestPage.getByText(/No leadership or membership has been assigned/)).toHaveCount(0);
    await expect(guestPage.getByText("Private outreach volunteer team")).toHaveCount(0);

    await signIn(member, E2E_USERS.stranger);
    expect((await member.request.get("/api/groups?id=" + caresId)).status()).toBe(404);
    const memberPage = await member.newPage();
    await memberPage.goto("/groups/" + caresId, { waitUntil: "domcontentloaded" });
    await expect(memberPage.getByRole("button", { name: "Open Manage" })).toHaveCount(0);
    await expect(memberPage.getByText("Private outreach volunteer team")).toHaveCount(0);
    expect(((await (await member.request.get("/api/groups")).json()).groups as Array<{ id: string }>).some(group => group.id === caresId)).toBe(false);
    expect((await member.request.post("/api/groups", { data: { action: "join", groupId: caresId } })).status()).toBeGreaterThanOrEqual(400);
    expect((await member.request.get("/api/groups?id=" + privateRegressionId)).status()).toBe(404);

    await signIn(leader, THEME_QA_WORKSPACE_LEADER);
    expect((await leader.request.get("/api/groups?id=" + caresId)).status()).toBe(404);
    expect((await leader.request.get("/api/groups?id=" + caresId + "&memberSearch=1&q=E")).status()).toBeGreaterThanOrEqual(400);
    const leaderPage = await leader.newPage();
    await leaderPage.goto("/groups/" + caresId, { waitUntil: "domcontentloaded" });
    await expect(leaderPage.getByText("404")).toBeVisible();
    await expect(leaderPage.getByRole("button", { name: "Open Manage" })).toHaveCount(0);
    await leaderPage.goto("/leadership/vision/workspaces?group=" + caresId, { waitUntil: "domcontentloaded" });
    await expect(leaderPage.getByRole("heading", { name: "Shanah Cares", exact: true })).toHaveCount(0);
    await expect(leaderPage.getByRole("region", { name: "Ministry tools" })).toHaveCount(0);
    expect((await leader.request.get("/api/groups?id=" + privateRegressionId)).status()).toBe(404);

    await signIn(admin, THEME_QA_FINANCE_ADMIN);
    const adminDetail = await admin.request.get("/api/groups?id=" + caresId);
    expect(adminDetail.status()).toBe(200);
    const adminGroup = (await adminDetail.json()).group as { canAdminister?: boolean; members: unknown[]; signupVisible?: boolean };
    expect(adminGroup.canAdminister).toBe(true);
    expect(adminGroup.members).toEqual([]);
    expect(((await (await admin.request.get("/api/groups")).json()).groups as Array<{ id: string }>).some(group => group.id === caresId)).toBe(true);
    expect((await admin.request.get("/api/groups?id=" + privateRegressionId)).status()).toBe(404);
    const adminPage = await admin.newPage();
    await adminPage.addInitScript(() => localStorage.setItem("shanah-app-theme", "dark"));
    await adminPage.goto("/groups/" + caresId, { waitUntil: "domcontentloaded" });
    await expect(adminPage.getByText("Shanah Cares").first()).toBeVisible();
    await expect(adminPage.getByText(/No leadership or membership has been assigned/).first()).toBeVisible();
    await adminPage.getByRole("button", { name: "Open Manage" }).first().click();
    await expect(adminPage.getByText(/Add the first member, then make that person a leader or assistant/).first()).toBeVisible();
    await adminPage.setViewportSize({ width: 1280, height: 900 });
    await adminPage.evaluate(() => localStorage.setItem("shanah-app-theme", "light"));
    await adminPage.reload({ waitUntil: "domcontentloaded" });
    await expect(adminPage.getByRole("button", { name: "Open Manage" }).first()).toBeVisible();

    await signIn(pastor, THEME_QA_LEADER);
    const pastorDetail = await pastor.request.get("/api/groups?id=" + caresId);
    expect(pastorDetail.status()).toBe(200);
    expect(((await pastorDetail.json()).group as { canAdminister?: boolean }).canAdminister).toBe(true);
    expect((await pastor.request.get("/api/groups?id=" + privateRegressionId)).status()).toBe(404);
    const workspaces = await (await pastor.request.get("/api/home/workspaces")).json() as { workspaces: Array<{ path: string; label: string }> };
    expect(workspaces.workspaces.some(item => item.path === "/leadership/vision/workspaces?group=" + caresId)).toBe(true);
    const pastorPage = await pastor.newPage();
    const browserDiagnostics: string[] = [];
    let collectingVisualDiagnostics = false;
    pastorPage.on("console", message => {
      if (collectingVisualDiagnostics && ["error", "warning"].includes(message.type())) {
        const entry = `${message.type()}: ${message.text()} ${JSON.stringify(message.location())}`;
        browserDiagnostics.push(entry);
        console.log("[Cares visual diagnostics]", entry);
      }
    });
    pastorPage.on("pageerror", error => {
      if (collectingVisualDiagnostics) {
        const entry = `pageerror: ${error.stack ?? error.message}`;
        browserDiagnostics.push(entry);
        console.log("[Cares visual diagnostics]", entry);
      }
    });
    await pastorPage.goto("/leadership/vision/workspaces?group=" + caresId, { waitUntil: "domcontentloaded" });
    await expect(pastorPage.getByRole("heading", { name: "Shanah Cares", exact: true })).toBeVisible();
    await expect(pastorPage.getByRole("heading", { name: "Onboarding still needed" })).toBeVisible();
    await expect(pastorPage.getByText("No Shanah Cares leader is assigned yet.")).toBeVisible();

    // Reproduce the exact production report: the Senior Pastor starts off-roster,
    // adds himself via the UI, and must keep the Manage tab and member search.
    await pastorPage.goto("/groups/" + caresId, { waitUntil: "domcontentloaded" });
    await pastorPage.getByRole("button", { name: "Open Manage" }).first().click();
    await pastorPage.getByPlaceholder("Add by email address").fill(THEME_QA_LEADER.email);
    await pastorPage.getByRole("button", { name: "Add by email", exact: true }).click();
    await expect(pastorPage.getByText("Members (1)", { exact: true })).toBeVisible();
    await expect(pastorPage.getByRole("tab", { name: "Manage" })).toBeVisible();
    const joinedPastor = (await (await pastor.request.get("/api/groups?id=" + caresId)).json()).group;
    expect(joinedPastor).toMatchObject({ isMember: true, isAdmin: false, canOverseeCares: true });
    const search = pastorPage.getByPlaceholder("Search by name or email");
    await search.fill("E");
    await expect(pastorPage.getByRole("button", { name: /E2E Stranger/ })).toBeVisible();
    await pastorPage.getByRole("button", { name: /E2E Stranger/ }).click();
    await expect(pastorPage.getByText("Members (2)", { exact: true })).toBeVisible();
    const alreadyAdded = (await (await pastor.request.get("/api/groups?id=" + caresId + "&memberSearch=1&q=E2E%20Stranger")).json()).members;
    expect(alreadyAdded).toEqual([]);
    await expect(pastorPage.getByRole("tab", { name: "Manage" })).toBeVisible();

    // In-roster ordinary members may see Cares but cannot search, add or promote.
    const ordinary = (await (await member.request.get("/api/groups?id=" + caresId)).json()).group;
    expect(ordinary).toMatchObject({ isMember: true, canOverseeCares: false });
    await memberPage.goto("/groups/" + caresId, { waitUntil: "domcontentloaded" });
    await expect(memberPage.getByRole("tab", { name: "Manage" })).toHaveCount(0);
    expect((await member.request.get("/api/groups?id=" + caresId + "&memberSearch=1&q=E")).status()).toBeGreaterThanOrEqual(400);
    expect((await member.request.post("/api/groups", { data: { action: "add-member", groupId: caresId, userId: E2E_USERS.partnerA.id } })).status()).toBeGreaterThanOrEqual(400);

    // Admin Group authority must likewise survive adding oneself to the roster.
    await adminPage.goto("/groups/" + caresId, { waitUntil: "domcontentloaded" });
    await adminPage.getByRole("button", { name: "Open Manage" }).first().click();
    await adminPage.getByPlaceholder("Add by email address").fill(THEME_QA_FINANCE_ADMIN.email);
    await adminPage.getByRole("button", { name: "Add by email", exact: true }).click();
    await expect(adminPage.getByText("Members (3)", { exact: true })).toBeVisible();
    await expect(adminPage.getByRole("tab", { name: "Manage" })).toBeVisible();
    expect((await (await admin.request.get("/api/groups?id=" + caresId)).json()).group).toMatchObject({ isMember: true, canOverseeCares: true });
    await adminPage.getByPlaceholder("Search by name or email").fill("E2E Partner A");
    await adminPage.getByRole("button", { name: /E2E Partner A/ }).click();
    await expect(adminPage.getByText("Members (4)", { exact: true })).toBeVisible();

    // Capture joined-Pastor controls in both themes and viewport widths.
    const screenshotDir = path.join(process.cwd(), "test-results", "theme-qa", "cares-roster-management");
    mkdirSync(screenshotDir, { recursive: true });
    collectingVisualDiagnostics = true;
    for (const [width, height, viewportName] of [[390, 844, "mobile"], [1280, 900, "desktop"]] as const) {
      for (const theme of ["light", "dark"] as const) {
        await pastorPage.setViewportSize({ width, height });
        await pastorPage.evaluate(value => localStorage.setItem("shanah-app-theme", value), theme);
        await pastorPage.reload({ waitUntil: "domcontentloaded" });
        await pastorPage.getByRole("tab", { name: "Manage" }).click();
        await expect(pastorPage.getByText("Members (4)", { exact: true })).toBeVisible();
        await expect(pastorPage.getByPlaceholder("Search by name or email")).toBeVisible();
        await expect(pastorPage.getByRole("button", { name: "Make leader", exact: true }).first()).toBeVisible();
        await expect.poll(() => pastorPage.locator("html").evaluate(el => el.classList.contains("dark"))).toBe(theme === "dark");
        const prefix = path.join(screenshotDir, viewportName + "-" + theme);
        const searchField = pastorPage.getByPlaceholder("Search by name or email");
        const lastAction = pastorPage.getByRole("button", { name: "Remove", exact: true }).last();
        await pastorPage.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await pastorPage.screenshot({ path: prefix + "-top.png" });
        await searchField.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
        await expect(searchField).toBeInViewport({ ratio: 1 });
        await searchField.click({ trial: true });
        await pastorPage.screenshot({ path: prefix + "-members.png" });
        await lastAction.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
        await expect(lastAction).toBeInViewport({ ratio: 1 });
        await lastAction.click({ trial: true });
        if (viewportName === "mobile") {
          const nav = pastorPage.getByRole("navigation", { name: "Primary", exact: true });
          await expect(nav).toBeVisible();
          const navBox = await nav.boundingBox();
          const actionBox = await lastAction.boundingBox();
          expect(actionBox!.height).toBeGreaterThanOrEqual(44);
          expect(actionBox!.y + actionBox!.height).toBeLessThan(navBox!.y);
        }
        await pastorPage.screenshot({ path: prefix + "-roster.png" });
        const layout = await pastorPage.evaluate(() => ({
          viewport: window.innerWidth,
          document: document.documentElement.scrollWidth,
          overflowing: Array.from(document.querySelectorAll("main *")).filter(el => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && (rect.left < -1 || rect.right > window.innerWidth + 1);
          }).slice(0, 12).map(el => ({ tag: el.tagName, className: el.getAttribute("class"), width: el.getBoundingClientRect().width })),
        }));
        expect(layout.document, JSON.stringify(layout)).toBeLessThanOrEqual(layout.viewport);
      }
    }
    collectingVisualDiagnostics = false;
    writeFileSync(path.join(screenshotDir, "browser-diagnostics.json"), JSON.stringify(browserDiagnostics, null, 2));
    expect(browserDiagnostics.filter(entry => entry.startsWith("pageerror:") || (entry.startsWith("error:") && !entry.includes("Failed to load resource"))), "Unresolved browser errors during Cares visual QA").toEqual([]);
    const added = await admin.request.post("/api/groups", { data: { action: "add-member", groupId: caresId, userId: E2E_USERS.partnerB.id } });
    expect(added.status(), await added.text()).toBe(200);
    await pastorPage.reload({ waitUntil: "domcontentloaded" });
    await pastorPage.getByRole("tab", { name: "Manage" }).click();
    const strangerRow = pastorPage.getByText(E2E_USERS.stranger.name, { exact: true }).locator("xpath=../..");
    await strangerRow.getByRole("button", { name: "Make assistant", exact: true }).click();
    await expect(strangerRow.getByText(/Assistant leader/)).toBeVisible();
    await adminPage.reload({ waitUntil: "domcontentloaded" });
    await adminPage.getByRole("tab", { name: "Manage" }).click();
    const partnerRow = adminPage.getByText(E2E_USERS.partnerA.name, { exact: true }).locator("xpath=../..");
    await partnerRow.getByRole("button", { name: "Make leader", exact: true }).click();
    await expect(partnerRow.getByRole("button", { name: "Make leader", exact: true })).toHaveCount(0);
    await expect(adminPage.getByText(`Made ${E2E_USERS.partnerA.name} a group leader.`, { exact: true })).toBeVisible();
    // An ordinary assistant keeps member-management authority but cannot assign leaders.
    await memberPage.reload({ waitUntil: "domcontentloaded" });
    await memberPage.getByRole("tab", { name: "Manage" }).click();
    await expect(memberPage.getByPlaceholder("Search by name or email")).toBeVisible();
    await expect(memberPage.getByRole("button", { name: "Make leader", exact: true })).toHaveCount(0);
    expect((await member.request.post("/api/groups", { data: { action: "promote-admin", groupId: caresId, memberId: E2E_USERS.partnerA.id } })).status()).toBeGreaterThanOrEqual(400);
    // The final API checks exercise the same isolated JSON store as the pages.
    // Finish the browser portion first: outstanding router/session refreshes must
    // not race the direct mutation or the fixture restoration in finally.
    await Promise.all([guestPage.close(), memberPage.close(), leaderPage.close(), adminPage.close(), pastorPage.close()]);
    const beforePromotion = await pastor.request.get("/api/groups?id=" + caresId);
    expect(beforePromotion.status()).toBe(200);
    const beforeGroup = (await beforePromotion.json()).group;
    expect(beforeGroup.adminIds).toContain(E2E_USERS.partnerA.id);
    expect(beforeGroup.assistantAdminIds).toContain(E2E_USERS.stranger.id);
    expect(beforeGroup.adminIds).not.toContain(E2E_USERS.stranger.id);

    const promoted = await pastor.request.post("/api/groups", { data: { action: "promote-admin", groupId: caresId, memberId: E2E_USERS.stranger.id } });
    expect(promoted.status(), await promoted.text()).toBe(200);
    const promotedGroup = (await promoted.json()).group;
    expect(promotedGroup.adminIds, "Promotion response must include the new leader").toContain(E2E_USERS.stranger.id);
    expect(promotedGroup.assistantAdminIds).not.toContain(E2E_USERS.stranger.id);
    expect(promotedGroup.members).toEqual(expect.arrayContaining([expect.objectContaining({ id: E2E_USERS.stranger.id, isAdmin: true, isAssistantLeader: false })]));
    // Independently confirm the durable state and that the previous leader survives.
    const persisted = await pastor.request.get("/api/groups?id=" + caresId);
    expect(persisted.status()).toBe(200);
    const persistedGroup = (await persisted.json()).group;
    expect(persistedGroup.adminIds).toEqual(expect.arrayContaining([E2E_USERS.partnerA.id, E2E_USERS.stranger.id]));
    expect(persistedGroup.assistantAdminIds).not.toContain(E2E_USERS.stranger.id);
    expect(persistedGroup.members).toEqual(expect.arrayContaining([expect.objectContaining({ id: E2E_USERS.stranger.id, isAdmin: true, isAssistantLeader: false })]));
    const unauthorizedDenied = await leader.request.post("/api/groups", { data: { action: "add-member", groupId: caresId, userId: E2E_USERS.counselor.id } });
    expect(unauthorizedDenied.status()).toBeGreaterThanOrEqual(400);
  } finally {
    await Promise.all([guest.close(), member.close(), leader.close(), admin.close(), pastor.close()]);
    writeFileSync(groupsPath, originalGroups);
    writeFileSync(rolesPath, originalRoles);
  }
});
