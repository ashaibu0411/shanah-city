import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { E2E_DATA, E2E_USERS } from "./helpers/e2e-isolated-data";
import { THEME_QA_FINANCE_ADMIN, THEME_QA_LEADER, THEME_QA_WORKSPACE_LEADER } from "../scripts/e2e-theme-qa-setup";

const caresId = "group-shanah-cares";
const privateRegressionId = "group-private-regression";
const groupsPath = path.join(E2E_DATA, "groups.json");
const rolesPath = path.join(E2E_DATA, "pastoral-roles.json");

test("empty Shanah Cares is visible only to Senior Pastor and Admin Group", async ({ browser }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Isolated synthetic fixtures only");
  test.setTimeout(180_000);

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
    await pastorPage.goto("/leadership/vision/workspaces?group=" + caresId, { waitUntil: "domcontentloaded" });
    await expect(pastorPage.getByRole("heading", { name: "Shanah Cares", exact: true })).toBeVisible();
    await expect(pastorPage.getByRole("heading", { name: "Onboarding still needed" })).toBeVisible();
    await expect(pastorPage.getByText("No Shanah Cares leader is assigned yet.")).toBeVisible();

    const added = await admin.request.post("/api/groups", { data: { action: "add-member", groupId: caresId, userId: E2E_USERS.stranger.id } });
    expect(added.status(), await added.text()).toBe(200);
    const assistant = await admin.request.post("/api/groups", { data: { action: "promote-assistant", groupId: caresId, memberId: E2E_USERS.stranger.id } });
    expect(assistant.status(), await assistant.text()).toBe(200);
    const promoted = await pastor.request.post("/api/groups", { data: { action: "promote-admin", groupId: caresId, memberId: E2E_USERS.stranger.id } });
    expect(promoted.status(), await promoted.text()).toBe(200);
    expect(((await promoted.json()).group as { members: Array<{ id: string; isAdmin: boolean }> }).members.some(entry => entry.id === E2E_USERS.stranger.id && entry.isAdmin)).toBe(true);
    const unauthorizedDenied = await leader.request.post("/api/groups", { data: { action: "add-member", groupId: caresId, userId: THEME_QA_FINANCE_ADMIN.id } });
    expect(unauthorizedDenied.status()).toBeGreaterThanOrEqual(400);
  } finally {
    writeFileSync(groupsPath, originalGroups);
    writeFileSync(rolesPath, originalRoles);
    await Promise.all([guest.close(), member.close(), leader.close(), admin.close(), pastor.close()]);
  }
});
