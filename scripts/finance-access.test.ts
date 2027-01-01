import assert from "node:assert/strict";
import fs from "node:fs";
import {
  allowsFinanceAction,
  canOpenFinanceWorkspace,
  defaultFinanceSection,
  financeAccessPresentation,
  financeSectionAllowed,
  rolesForAccessLevel,
} from "../src/lib/finance-team/roles";
import { financeHref, financeParent } from "../src/lib/finance-team/navigation";

const pastor = { roles: [] as const, isAdmin: false, canManageAccess: true, isSeniorPastor: true };
const accessAdmin = { roles: [] as const, isAdmin: false, canManageAccess: true, isSeniorPastor: false };
const outsider = { roles: [] as const, isAdmin: true, canManageAccess: false };
const counter = { roles: ["counter"] as const, isAdmin: false, canManageAccess: false };
const officer = { roles: ["reviewer", "entry"] as const, isAdmin: false, canManageAccess: false };
const administrator = { roles: ["director"] as const, isAdmin: false, canManageAccess: false };

assert.equal(allowsFinanceAction({ ...outsider, action: "read" }), false);
assert.equal(allowsFinanceAction({ ...outsider, action: "manage_team" }), false);
assert.equal(allowsFinanceAction({ ...outsider, action: "record" }), false);
assert.equal(canOpenFinanceWorkspace(outsider), false);
assert.equal(financeSectionAllowed(outsider, "donors"), false);
assert.equal(financeSectionAllowed(outsider, ""), false);

assert.equal(allowsFinanceAction({ ...pastor, action: "manage_team" }), true);
assert.equal(allowsFinanceAction({ ...pastor, action: "read" }), true);
assert.equal(allowsFinanceAction({ ...pastor, action: "record" }), true);
assert.equal(allowsFinanceAction({ ...pastor, action: "manage_funds" }), true);
assert.equal(canOpenFinanceWorkspace(pastor), true);
assert.equal(financeSectionAllowed(pastor, "access"), true);
assert.equal(financeSectionAllowed(pastor, "donors"), true);
assert.equal(defaultFinanceSection(pastor), "");
assert.equal(allowsFinanceAction({ ...accessAdmin, action: "manage_team" }), true);
assert.equal(allowsFinanceAction({ ...accessAdmin, action: "read" }), false);
assert.equal(financeSectionAllowed(accessAdmin, "donors"), false);
assert.equal(defaultFinanceSection(accessAdmin), "access");

assert.equal(allowsFinanceAction({ ...counter, action: "count" }), true);
assert.equal(allowsFinanceAction({ ...counter, action: "submit_count" }), true);
assert.equal(allowsFinanceAction({ ...counter, action: "count_read" }), true);
assert.equal(allowsFinanceAction({ ...counter, action: "read" }), false);
assert.equal(allowsFinanceAction({ ...counter, action: "record" }), false);
assert.equal(allowsFinanceAction({ ...counter, action: "export" }), false);
assert.equal(allowsFinanceAction({ ...counter, action: "statement" }), false);
assert.equal(allowsFinanceAction({ ...counter, action: "covenant_read" }), false);
assert.equal(allowsFinanceAction({ ...counter, action: "manage_team" }), false);
assert.equal(financeSectionAllowed(counter, "sheets"), true);
assert.equal(financeSectionAllowed(counter, "count"), true);
assert.equal(financeSectionAllowed(counter, "donors"), false);
assert.equal(financeSectionAllowed(counter, "activity"), false);
assert.equal(financeSectionAllowed(counter, "reports"), false);
assert.equal(financeSectionAllowed(counter, "statements"), false);
assert.equal(financeSectionAllowed(counter, "covenant"), false);
assert.equal(financeSectionAllowed(counter, "access"), false);
assert.equal(defaultFinanceSection(counter), "sheets");
assert.equal(canOpenFinanceWorkspace({ roles: [], canManageAccess: false }), false);
assert.equal(allowsFinanceAction({ ...outsider, action: "reconcile_view" }), false);
assert.equal(allowsFinanceAction({ ...outsider, action: "reconcile_approve" }), false);
assert.equal(allowsFinanceAction({ ...counter, action: "reconcile_view" }), false);
assert.equal(allowsFinanceAction({ ...counter, action: "reconcile_preview" }), false);
assert.equal(financeSectionAllowed(counter, "reconciliation"), false);
assert.equal(financeSectionAllowed(counter, "payouts"), false);
assert.equal(financeSectionAllowed(officer, "payouts"), true);
assert.equal(financeSectionAllowed(pastor, "payouts"), true);
assert.equal(financeHref("payouts", true), "/finance/payouts?sample=1");
assert.equal(financeParent("payouts").label, "Reports");
assert.equal(financeParent("payouts").href, "/finance/reports");
assert.equal(allowsFinanceAction({ ...officer, action: "reconcile_view" }), true);
assert.equal(allowsFinanceAction({ ...officer, action: "reconcile_preview" }), true);
assert.equal(allowsFinanceAction({ ...officer, action: "reconcile_approve" }), false);
assert.equal(allowsFinanceAction({ ...administrator, action: "reconcile_approve" }), true);
assert.equal(allowsFinanceAction({ ...pastor, action: "reconcile_approve" }), true);
assert.equal(allowsFinanceAction({ ...administrator, action: "reconcile_approve", reconcileDenies: ["finance.deny.reconcile_approve"] }), false);
assert.equal(allowsFinanceAction({ ...officer, action: "reconcile_approve", reconcileGrants: ["finance.reconcile_approve"] }), true);
assert.equal(allowsFinanceAction({ ...outsider, action: "reconcile_approve", reconcileGrants: ["finance.reconcile_approve"] }), true);
assert.equal(allowsFinanceAction({ ...outsider, action: "reconcile_view", reconcileGrants: ["finance.reconcile_view"] }), true);
assert.equal(financeSectionAllowed({ ...outsider, reconcileGrants: ["finance.reconcile_view"] }, "reconciliation"), true);
assert.equal(financeSectionAllowed({ ...outsider, reconcileGrants: ["finance.reconcile_view"] }, "donors"), false);
assert.equal(canOpenFinanceWorkspace({ ...outsider, reconcileGrants: ["finance.reconcile_view"] }), true);
assert.equal(defaultFinanceSection({ roles: [], reconcileGrants: ["finance.reconcile_view"] }), "reconciliation");

assert.equal(allowsFinanceAction({ ...officer, action: "read" }), true);
assert.equal(allowsFinanceAction({ ...officer, action: "record" }), true);
assert.equal(allowsFinanceAction({ ...officer, action: "approve" }), true);
assert.equal(allowsFinanceAction({ ...officer, action: "export" }), true);
assert.equal(allowsFinanceAction({ ...officer, action: "manage_funds" }), false);
assert.equal(allowsFinanceAction({ ...officer, action: "manage_team" }), false);
assert.equal(financeSectionAllowed(officer, "donors"), true);
assert.equal(financeSectionAllowed(officer, "activity"), true);
assert.equal(financeSectionAllowed(officer, "reports"), true);
assert.equal(financeSectionAllowed(officer, "access"), false);
assert.equal(defaultFinanceSection(officer), "");

assert.equal(allowsFinanceAction({ ...administrator, action: "manage_funds" }), true);
assert.equal(allowsFinanceAction({ ...administrator, action: "read" }), true);
assert.equal(allowsFinanceAction({ ...administrator, action: "manage_team" }), false);
assert.equal(allowsFinanceAction({ ...administrator, canManageAccess: true, action: "manage_team" }), true);
assert.deepEqual(rolesForAccessLevel("administrator"), ["director"]);
assert.deepEqual(rolesForAccessLevel("officer"), ["reviewer", "entry"]);
assert.deepEqual(rolesForAccessLevel("counter"), ["counter"]);
assert.equal(financeAccessPresentation(["director"]).label, "Finance Administrator");
assert.equal(financeAccessPresentation(["reviewer", "entry"]).label, "Finance Officer");
assert.equal(financeAccessPresentation(["counter"]).label, "Sunday Offering Counter");
assert.equal(financeAccessPresentation(["viewer"]).label, "Read-only viewer");

assert.equal(financeHref("access"), "/finance/access");
assert.deepEqual(financeParent("access"), { href: "/finance?more=1", label: "More" });

const roles = fs.readFileSync("src/lib/finance-team/roles.ts", "utf8");
const roleActions = roles.slice(roles.indexOf("const ROLE_ACTIONS"));
const counterBlock = roleActions.slice(roleActions.indexOf("counter:"), roleActions.indexOf("reviewer:"));
assert.equal(counterBlock.includes("\"read\""), false);
assert.equal(counterBlock.includes("count_read"), true);

const access = fs.readFileSync("src/lib/finance-team/access-server.ts", "utf8");
assert.equal(access.includes("active: true"), true);
assert.equal(access.includes("FINANCE_ACCESS_ADMIN_PERMISSION"), true);
assert.equal(roles.includes("finance.access_admin"), true);

const workspace = fs.readFileSync("src/lib/finance-team/workspace-server.ts", "utf8");
const setter = workspace.slice(workspace.indexOf("export async function setFinanceAccess"), workspace.indexOf("export async function grantFinanceRole"));
assert.equal(setter.includes("prisma.user.update"), false);
assert.equal(setter.includes("prisma.user.create"), false);
assert.equal(setter.includes("user.role"), false);
const search = workspace.slice(workspace.indexOf("export async function searchMembers"), workspace.indexOf("export async function searchGuestDonors"));
assert.equal(search.includes('assertAnyFinanceAction(actor, ["read", "manage_team"])'), true);
assert.equal(search.includes("return searchChurchDirectory(query, offset)"), true);
const directory = fs.readFileSync("src/lib/member-directory-server.ts", "utf8");
for (const field of ["name", "displayName", "email"]) assert.equal(directory.includes(field + ": { startsWith: q"), true);
assert.equal(directory.includes("userIdsByPhoneDigits(digits)"), true);
const donors = workspace.slice(workspace.indexOf("export async function listDonors"), workspace.indexOf("export async function listAcknowledgments"));
assert.equal(donors.includes('assertFinanceAction(actor, "read")'), true);
const dashboard = workspace.slice(workspace.indexOf("export async function financeDashboard"), workspace.indexOf("export async function listPending"));
assert.equal(dashboard.indexOf('scope === "counts"') < dashboard.indexOf("donorName"), true);

const page = fs.readFileSync("src/app/finance/[[...section]]/page.tsx", "utf8");
assert.equal(page.includes("financeSectionAllowed"), true);
assert.equal(page.includes("canOpenFinanceWorkspace"), true);

const route = fs.readFileSync("src/app/api/finance/team/route.ts", "utf8");
assert.equal(route.includes('action === "set-access"'), true);
assert.equal(route.includes("private, no-store"), true);

const ui = fs.readFileSync("src/components/finance-team/FinanceWorkspace.tsx", "utf8");
assert.equal(ui.includes("Finance Team Access"), true);
assert.equal(ui.includes("showDonors"), true);
assert.equal(ui.includes("window.location.assign(\"/\")"), true);

console.log("finance-access.test.ts OK");
