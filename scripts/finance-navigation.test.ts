import assert from "node:assert/strict";
import { resolvePageBackLink } from "../src/lib/page-back-navigation";
import { financeHref, financeParent, safeFinanceFrom } from "../src/lib/finance-team/navigation";

assert.equal(resolvePageBackLink("/finance"), null);
assert.equal(resolvePageBackLink("/finance/record"), null);
assert.equal(resolvePageBackLink("/finance/count"), null);
assert.equal(resolvePageBackLink("/covenant"), null);
assert.notEqual(resolvePageBackLink("/finance/record")?.href, "/");

assert.deepEqual(financeParent("record"), { href: "/finance", label: "Finance" });
assert.deepEqual(financeParent("count"), { href: "/finance/sheets", label: "Service counts" });
assert.deepEqual(financeParent("categories"), { href: "/finance/settings", label: "Finance settings" });
assert.deepEqual(financeParent("settings"), { href: "/finance?more=1", label: "More" });
assert.deepEqual(financeParent("reconcile"), { href: "/finance/reports", label: "Reports" });
assert.deepEqual(financeParent("reconciliation"), { href: "/finance/reports", label: "Reports" });
assert.deepEqual(financeParent("service-counts/reconciliation"), { href: "/finance/sheets", label: "Service counts" });
assert.equal(financeHref("reconcile"), "/finance/reconciliation");
assert.equal(financeHref("reconciliation"), "/finance/reconciliation");
assert.equal(financeHref("service-counts/reconciliation", true), "/finance/service-counts/reconciliation?sample=1");
assert.deepEqual(financeParent("donors", { memberId: "member-1" }), { href: "/finance/donors", label: "Donors" });
assert.deepEqual(financeParent("record", { from: "pending" }), { href: "/finance/pending", label: "Pending review" });
assert.equal(safeFinanceFrom("https://evil.example"), "");
assert.equal(financeHref("record", true, { from: "pending" }), "/finance/record?sample=1&from=pending");
assert.equal(financeHref("../admin"), "/finance");

console.log("finance-navigation.test.ts OK");
