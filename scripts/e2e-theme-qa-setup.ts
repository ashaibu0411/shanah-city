import bcrypt from "bcryptjs";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prepareE2eIsolatedData, E2E_DATA } from "../e2e/helpers/e2e-isolated-data";
import { seedThemeQaFixtures, THEME_QA_IDS } from "./theme-qa/fixtures";

export const THEME_QA_LEADER = {
  id: "theme-qa-leader",
  email: "theme-qa-leader@test.local",
  name: "Theme QA Leader",
  password: "ThemeQaLeader!local",
};

export const THEME_QA_FINANCE_ADMIN = {
  id: "theme-qa-finance-admin",
  email: "theme-qa-finance-admin@test.local",
  name: "Synthetic Finance Admin",
  password: "ThemeQaFinance!local",
};

export const THEME_QA_FINANCE_GUIDE_COUNTER = {
  id: "theme-qa-finance-guide-counter",
  email: "theme-qa-finance-guide-counter@test.local",
  name: "Synthetic Finance Counter",
  password: "ThemeQaCounter!local",
};

// A ministry leader without pastoral or Finance privileges.
export const THEME_QA_WORKSPACE_LEADER = {
  id: "theme-qa-workspace-leader",
  email: "theme-qa-workspace-leader@test.local",
  name: "Synthetic Ministry Leader",
  password: "ThemeQaWorkspace!local",
};

export default async function globalSetup() {
  await prepareE2eIsolatedData();
  const file = join(E2E_DATA, "users.json");
  const users = JSON.parse(readFileSync(file, "utf8")) as Array<Record<string, unknown>>;
  const now = new Date().toISOString();
  users.push({
    id: THEME_QA_LEADER.id,
    name: THEME_QA_LEADER.name,
    email: THEME_QA_LEADER.email,
    campusId: "colorado",
    role: "leader",
    participationType: "member",
    notificationPrefs: {
      pushEnabled: false,
      devotions: false,
      messages: false,
      groupChat: false,
      announcements: false,
      worship: false,
      kids: false,
    },
    passwordHash: await bcrypt.hash(THEME_QA_LEADER.password, 10),
    family: [{ id: THEME_QA_IDS.child, name: "Synthetic Child", relationship: "child" }],
    createdAt: now,
    updatedAt: now,
  });
  users.push({ ...users[users.length - 1], id: THEME_QA_FINANCE_ADMIN.id, name: THEME_QA_FINANCE_ADMIN.name, email: THEME_QA_FINANCE_ADMIN.email, passwordHash: await bcrypt.hash(THEME_QA_FINANCE_ADMIN.password, 10), family: [] });
  users.push({ ...users[users.length - 1], id: THEME_QA_FINANCE_GUIDE_COUNTER.id, name: THEME_QA_FINANCE_GUIDE_COUNTER.name, email: THEME_QA_FINANCE_GUIDE_COUNTER.email, role: "member", passwordHash: await bcrypt.hash(THEME_QA_FINANCE_GUIDE_COUNTER.password, 10), family: [] });
  users.push({ ...users[users.length - 1], id: THEME_QA_WORKSPACE_LEADER.id, name: THEME_QA_WORKSPACE_LEADER.name, email: THEME_QA_WORKSPACE_LEADER.email, role: "member", passwordHash: await bcrypt.hash(THEME_QA_WORKSPACE_LEADER.password, 10), family: [] });
  writeFileSync(file, JSON.stringify(users, null, 2));
  seedThemeQaFixtures();
  const groupsFile = join(E2E_DATA, "groups.json");
  const groups = JSON.parse(readFileSync(groupsFile, "utf8")) as Array<Record<string, unknown>>;
  const adminGroup = groups.find(group => group.id === "group-admin");
  if (!adminGroup) throw new Error("Synthetic admin group missing.");
  adminGroup.memberIds = [THEME_QA_FINANCE_ADMIN.id];
  for (const [id, role] of [["group-choir", "adminIds"], ["group-young-adults", "assistantAdminIds"], ["group-men-legacy", "adminIds"], ["group-prayer", "adminIds"], ["group-ushering", "adminIds"], ["group-teens", "adminIds"], ["group-kids", "adminIds"]]) {
    const group = groups.find(entry => entry.id === id);
    if (!group) throw new Error("Synthetic ministry group missing: " + id);
    group.memberIds = [...group.memberIds as string[], THEME_QA_WORKSPACE_LEADER.id];
    group[role] = [...group[role] as string[], THEME_QA_WORKSPACE_LEADER.id];
  }
  const readinessFile = join(E2E_DATA, "ministry-readiness-completions.json");
  const readiness = existsSync(readinessFile) ? JSON.parse(readFileSync(readinessFile, "utf8")) : [];
  readiness.push({ id: "theme-qa-workspace-training-required", userId: THEME_QA_WORKSPACE_LEADER.id, readinessKey: "kids", groupId: "group-kids", groupName: "Kids Ministry", source: "training_required", score: 0, totalQuestions: 0, answers: {}, agreedAt: now, createdAt: now });
  writeFileSync(readinessFile, JSON.stringify(readiness, null, 2));
  // Keep the authorization fixture separate from all ordinary QA accounts.
  writeFileSync(groupsFile, JSON.stringify(groups, null, 2));
  const stampDir = join(process.cwd(), "test-results", "theme-qa");
  mkdirSync(stampDir, { recursive: true });
  const keepResults = process.env.THEME_QA_KEEP_RESULTS === "1" || existsSync(join(stampDir, ".keep"));
  if (!keepResults) {
    rmSync(join(stampDir, "routes"), { recursive: true, force: true });
    writeFileSync(join(stampDir, "started-at.txt"), String(Date.now()));
  }
  console.log("e2e-theme-qa-setup: synthetic leader ready");
}
