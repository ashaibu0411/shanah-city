import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { FinanceActor } from "../src/lib/finance-team/access-server";
import type { PaymentNotice } from "../src/lib/finance-team/giving-email";

async function run() {
  // Never connect to a real database or run this fixture in production.
  assert.notEqual(process.env.VERCEL_ENV, "production");
  assert.notEqual(process.env.NODE_ENV, "production");
  assert.ok(!process.env.DATABASE_URL?.trim(), "Run only without DATABASE_URL");
  Object.assign(process.env, { NODE_ENV: "test", MARRIAGE_E2E_ISOLATED: "1" });
  const dir = path.join(process.cwd(), ".e2e-isolated", "data");
  mkdirSync(dir, { recursive: true });
  const marker = path.join(dir, "giving-email-matching-fixture.txt");
  writeFileSync(marker, "1", { flag: "wx" });
  try {
    const { canPreviewGiverMatches, matchScannedGivers, searchReconciliationGivers } = await import("../src/lib/finance-team/giving-email-matching-server");
    const actor: FinanceActor = {
      user: { id: "synthetic", name: "Synthetic", email: "synthetic@example.test", campusId: "synthetic", family: [], createdAt: "", updatedAt: "" },
      isAdmin: false, isSeniorPastor: false, canManageAccess: false, roles: ["entry"], reconcileGrants: [], reconcileDenies: [],
    };
    const receipts: PaymentNotice[] = [
      { method: "zelle", donorName: "Synthetic Giving Member", reference: "1234567890", amountCents: 5000, noticeDate: "2027-01-01", suggestedFund: null, feeCents: null, reportedStatus: "Deposited" },
      { method: "cashapp", donorName: "Synthetic Giving Guest", reference: "D-TEST00000", amountCents: 3000, noticeDate: "2027-01-01", suggestedFund: "offering", feeCents: 93, reportedStatus: "Complete" },
    ];
    assert.equal(canPreviewGiverMatches(actor), true);
    const result = await matchScannedGivers(actor, receipts);
    assert.equal(result.status, "ready");
    if (result.status !== "ready") throw Error("Synthetic matching was unavailable");
    assert.deepEqual(result.matches.map(match => match.status), ["likely", "review"]);
    assert.deepEqual(result.matches.map(match => match.duplicate), [{ status: "reference_found", count: 1 }, { status: "possible_existing", count: 1 }]);
    assert.equal((await searchReconciliationGivers(actor, "Synthetic Giving"))?.options.length, 2);
    assert.equal(await searchReconciliationGivers(actor, "x"), null);
    const noRead: FinanceActor = { ...actor, roles: [], reconcileGrants: ["finance.reconcile_view", "finance.reconcile_preview"] };
    const denied: FinanceActor = { ...actor, reconcileDenies: ["finance.deny.reconcile_preview"] };
    for (const unauthorized of [noRead, denied]) {
      assert.equal(canPreviewGiverMatches(unauthorized), false);
      assert.deepEqual(await matchScannedGivers(unauthorized, receipts), { status: "permission_required", matches: [] });
      await assert.rejects(searchReconciliationGivers(unauthorized, "Synthetic"), /Finance permission required/);
    }
    console.log("finance-email-giver-matching-server.test.ts OK");
  } finally { rmSync(marker, { force: true }); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
