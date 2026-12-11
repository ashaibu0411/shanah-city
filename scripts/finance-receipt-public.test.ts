import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FINANCE_RECEIPT_TTL_SECONDS, financeReceiptToken, financeReceiptUrl, readFinanceReceiptToken } from "../src/lib/finance-team/receipt-link";
import { charitableAcknowledgment, DEFAULT_CHURCH_EIN } from "../src/lib/finance-team/church-legal";
import {
  presentPublicReceipt,
  publicReceiptFromContribution,
  publicReceiptFromGivingRecord,
} from "../src/lib/finance-team/public-receipt";

const secret = "receipt-secret";
const token = financeReceiptToken("fcon-1234", secret);
assert.ok(token);
assert.equal(readFinanceReceiptToken(token ?? "", secret), "fcon-1234");
assert.equal(readFinanceReceiptToken(token ?? "", "other-secret"), null);
assert.equal(readFinanceReceiptToken(`${token?.slice(0, -1)}x`, secret), null);
assert.equal(readFinanceReceiptToken("fcon-1234.1.signature", secret), null);
assert.equal(readFinanceReceiptToken("not-a-token", secret), null);
const expired = financeReceiptToken("fcon-1234", secret, new Date(Date.now() - (FINANCE_RECEIPT_TTL_SECONDS + 60) * 1000));
assert.equal(readFinanceReceiptToken(expired ?? "", secret), null);
const url = financeReceiptUrl("fcon-1234", secret, "https://shanahcity.org");
assert.match(url ?? "", /^https:\/\/shanahcity\.org\/give\/receipt\?t=/);
assert.equal(url?.includes("@"), false);
assert.equal(url?.includes("Pastor"), false);
assert.equal(url?.includes("offering"), false);

const acknowledgment = charitableAcknowledgment(DEFAULT_CHURCH_EIN);
const offering = presentPublicReceipt(
  publicReceiptFromContribution({
    status: "verified",
    donorKind: "member",
    amountCents: 100,
    givenOn: "2026-12-11",
    method: "anedot",
    allocations: [{ fundKey: "offering", amountCents: 100 }],
  }),
  acknowledgment,
);
assert.ok(offering);
assert.equal(offering?.amount, "1.00");
assert.equal(offering?.givenOn, "2026-12-11");
assert.equal(offering?.funds[0]?.name, "Offering");
assert.match(offering?.acknowledgment ?? "", /82-4763392/);
assert.match(offering?.acknowledgment ?? "", /No goods or services were provided/);
assert.match(offering?.acknowledgment ?? "", /admin@shanahcity\.org/);
assert.equal(JSON.stringify(offering).includes("Synthetic"), false);
assert.equal(JSON.stringify(offering).includes("member-id"), false);

assert.equal(
  presentPublicReceipt(
    publicReceiptFromContribution({
      status: "pending",
      donorKind: "member",
      amountCents: 100,
      givenOn: "2026-12-11",
      method: "anedot",
      allocations: [{ fundKey: "offering", amountCents: 100 }],
    }),
    acknowledgment,
  ),
  null,
);
assert.equal(
  presentPublicReceipt(
    publicReceiptFromContribution({
      status: "verified",
      donorKind: "anonymous",
      amountCents: 100,
      givenOn: "2026-12-11",
      method: "cash",
      allocations: [{ fundKey: "tithe", amountCents: 100 }],
    }),
    acknowledgment,
  ),
  null,
);

const processorGift = presentPublicReceipt(
  publicReceiptFromGivingRecord({
    amount: 1,
    amountCents: 100,
    effectiveAmount: 1,
    anedotReversalStatus: "none",
    fund: "offering",
    givenOn: "2026-12-11",
    method: "anedot",
    donorName: "Synthetic Donor",
  }),
  acknowledgment,
);
assert.equal(processorGift?.amount, "1.00");
assert.equal(processorGift?.funds[0]?.name, "Offering");
assert.equal(JSON.stringify(processorGift).includes("Synthetic"), false);

const refunded = presentPublicReceipt(
  publicReceiptFromGivingRecord({
    amount: 1,
    amountCents: 100,
    effectiveAmount: 0,
    anedotReversalStatus: "full",
    fund: "offering",
    givenOn: "2026-12-11",
    method: "anedot",
    donorName: "Synthetic Donor",
  }),
  acknowledgment,
);
assert.equal(refunded, null);

const partial = presentPublicReceipt(
  publicReceiptFromGivingRecord({
    amount: 10,
    amountCents: 1000,
    effectiveAmount: 4,
    anedotReversalStatus: "partial",
    fund: "tithe",
    givenOn: "2026-12-11",
    method: "stripe",
    donorName: "Synthetic Donor",
  }),
  acknowledgment,
);
assert.equal(partial?.amount, "4.00");
assert.equal(partial?.funds[0]?.name, "Tithes");

assert.equal(
  presentPublicReceipt(
    publicReceiptFromGivingRecord({
      amount: 1,
      amountCents: 100,
      effectiveAmount: 1,
      anedotReversalStatus: "none",
      fund: "offering",
      givenOn: "2026-12-11",
      method: "anedot",
      donorName: "Anonymous",
    }),
    acknowledgment,
  ),
  null,
);

const page = readFileSync(join(process.cwd(), "src/app/give/receipt/page.tsx"), "utf8");
assert.equal(page.includes("donorName"), false);
assert.equal(page.includes("donorEmail"), false);
assert.equal(page.includes("donorPhone"), false);
assert.equal(page.includes("userId"), false);
assert.match(page, /officialReceiptAcknowledgment/);
assert.match(page, /NODE_ENV !== "production"/);

console.log("finance receipt public checks passed");
