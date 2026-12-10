import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { verifyAnedotWebhookSignature } from "../src/lib/anedot-webhook-signature";
import {
  anedotClassificationChoice,
  anedotSettlementAt,
  anedotSettlementResourceId,
  holdAnedotSettlement,
  markPendingSettlementApplied,
  mergePendingAnedotSettlement,
  queueHeldAnedotSettlement,
  type PendingAnedotSettlement,
} from "../src/lib/anedot-settlement-queue";

const reported = {
  event: "donation_settled",
  id: "31487619",
  payload: {
    donation: {
      id: "db6bf27c3216cdbd73ed4",
      settlement_date: "December 9, 2026, 18:06:38 UTC",
    },
  },
};

const settlementAt = anedotSettlementAt(reported);
assert.ok(settlementAt);
assert.equal(settlementAt.toISOString(), "2026-12-09T18:06:38.000Z");
assert.equal(anedotSettlementResourceId(reported), "31487619");
assert.equal(anedotSettlementResourceId({ event: "donation_settled", payload: { donation: { id: "db6bf27c3216cdbd73ed4" } } }), null);

assert.equal(holdAnedotSettlement({
  eventType: "donation_settled",
  webhookGross: null,
  ledgerGross: 1.34,
  givingRecordId: "give-posted",
}), false);

assert.equal(holdAnedotSettlement({
  eventType: "donation_settled",
  webhookGross: null,
  ledgerGross: null,
  givingRecordId: null,
}), true);

assert.equal(anedotClassificationChoice("offering"), "offering");
assert.equal(anedotClassificationChoice("tithe"), "tithe");
assert.equal(anedotClassificationChoice(""), null);

const incoming: PendingAnedotSettlement = {
  anedotDonationId: "db6bf27c3216cdbd73ed4",
  settlementAt,
  resourceId: "31487619",
  requestId: "req-1",
  appliedAt: null,
};

let stored: PendingAnedotSettlement | null = null;
let saves = 0;
const gifts = new Set<string>();
let alerts = 0;
const reviewExists = true;

async function main() {
async function deliver(requestId: string, duplicate: boolean, failSave = false) {
  try {
    const result = await queueHeldAnedotSettlement({
      reserve: async () => ({ duplicate }),
      save: async () => {
        if (failSave) throw new Error("database unavailable");
        saves += 1;
        stored = mergePendingAnedotSettlement(stored, { ...incoming, requestId });
      },
      finalize: async (outcome) => {
        assert.equal(outcome, "settlement_queued");
      },
    });
    if (result.outcome === "settlement_queued" && !reviewExists) alerts += 1;
    return result;
  } catch {
    return { status: 500 as const, outcome: "ledger_error" as const };
  }
}

const first = await deliver("req-1", false);
assert.equal(first.status, 200);
assert.equal(first.outcome, "settlement_queued");
assert.equal(saves, 1);
assert.equal(alerts, 0);
assert.equal(gifts.size, 0);
assert.equal(stored?.settlementAt?.toISOString(), "2026-12-09T18:06:38.000Z");
assert.equal(stored?.anedotDonationId, "db6bf27c3216cdbd73ed4");

const replay = await deliver("req-1", true);
assert.equal(replay.status, 200);
assert.equal(replay.outcome, "duplicate_request");
assert.equal(saves, 1);
assert.equal(alerts, 0);

const laterDate = new Date("2026-12-10T00:00:00.000Z");
const retried = await deliver("req-2", false);
assert.equal(retried.status, 200);
assert.equal(saves, 2);
stored = mergePendingAnedotSettlement(stored, { ...incoming, requestId: "req-2", settlementAt: laterDate });
assert.equal(stored?.settlementAt?.toISOString(), "2026-12-09T18:06:38.000Z");
assert.equal(alerts, 0);
assert.equal(gifts.size, 0);

const failed = await deliver("req-3", false, true);
assert.equal(failed.status, 500);
assert.equal(failed.outcome, "ledger_error");
assert.equal(saves, 2);

assert.equal(verifyAnedotWebhookSignature("{}", "deadbeef", "secret"), false);

const appliedAt = new Date("2026-12-10T18:00:00.000Z");
const unposted = markPendingSettlementApplied(stored, null, appliedAt);
assert.equal(unposted?.appliedAt, null);
gifts.add("give-1");
const applied = markPendingSettlementApplied(stored, "give-1", appliedAt);
assert.equal(applied?.appliedAt?.toISOString(), appliedAt.toISOString());
const again = markPendingSettlementApplied(applied, "give-1", new Date("2026-12-11T00:00:00.000Z"));
assert.equal(again?.appliedAt?.toISOString(), appliedAt.toISOString());
assert.equal(gifts.size, 1);

const webhook = readFileSync(path.join(process.cwd(), "src/lib/anedot-webhook-server.ts"), "utf8");
assert.doesNotMatch(webhook, /status: 409/);
assert.match(webhook, /queueHeldAnedotSettlement/);
assert.match(webhook, /txMarkPendingAnedotSettlementApplied/);

const post = readFileSync(path.join(process.cwd(), "src/lib/finance-team/anedot-review-post.ts"), "utf8");
assert.match(post, /anedotClassificationChoice/);
assert.match(post, /providerFund: review.providerFund/);
assert.doesNotMatch(post, /data: \{ providerFund: fund/);

console.log("anedot-settlement-queue.test.ts OK");
}

void main();
