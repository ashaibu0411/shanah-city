import assert from "node:assert/strict";
import type { Prisma } from "@prisma/client";
import type { ContributionDraft } from "../src/lib/finance-team/entry";
import type { PaymentNotice } from "../src/lib/finance-team/giving-email";
import { commitConfirmedEmailGift } from "../src/lib/finance-team/giving-email-record";

const receipt: PaymentNotice = { method:"zelle",reference:"1234567890",donorName:"Synthetic Member",amountCents:2500,feeCents:null,noticeDate:"2027-01-01",suggestedFund:null,reportedStatus:"Deposited" };
const draft: ContributionDraft = { idempotencyKey:"finance-email:zelle:1234567890", donorKind:"member",userId:"synthetic",donorName:receipt.donorName, amountCents:receipt.amountCents,method:receipt.method,reference:receipt.reference,givenOn:"2027-01-01", allocations:[{fundKey:"offering",amountCents:receipt.amountCents}],acknowledgmentPreference:"in_app" };
const base = {receipt,draft,fundKey:"offering",actorId:"synthetic-admin",actorName:"Synthetic Finance",contributionId:"con-1",recordId:"gift-1",allocationId:"alloc-1",auditId:"audit-1",now:new Date("2027-01-01T20:00Z")};
const member = {name:receipt.donorName,displayName:"Synthetic Member",email:"SYNTHETIC@example.test",phone:null};
function fake(options: { existing?: unknown[]; legacy?: unknown[]; intent?: boolean; memberMissing?: boolean; guestEmailMatches?: boolean; failAudit?: boolean } = {}) {
  const writes: Array<{table:string;data:Record<string,unknown>}> = [];
  const create = (table:string) => async ({data}:{data:Record<string,unknown>}) => {
    if (options.failAudit && table === "audit") throw new Error("synthetic audit failure");
    writes.push({table,data}); return data;
  };
  const tx = {
    financeContribution:{findMany:async () => options.existing ?? [],create:create("contribution")},
    givingRecord:{findMany:async () => options.legacy ?? [],create:create("giving")},
    user:{findUnique:async () => options.memberMissing ? null : member,findFirst:async () => options.guestEmailMatches ? {id:"synthetic"} : null},
    givingHubOffPlatformIntent:{findFirst:async () => options.intent ? {id:"pending"} : null},
    financeAuditEvent:{create:create("audit")},
  } as unknown as Prisma.TransactionClient;
  return {tx,writes};
}
async function run() {
  const successful = fake();
  const record = await commitConfirmedEmailGift(successful.tx,base);
  assert.equal(record.id,"con-1");
  assert.deepEqual(successful.writes.map(row => row.table),["giving","contribution","audit"]);
  assert.equal(successful.writes[0].data.amountCents,2500);
  assert.equal(successful.writes[0].data.userId,"synthetic");
  assert.equal(successful.writes[0].data.donorEmail,"synthetic@example.test");
  assert.equal(successful.writes[1].data.status,"verified");
  assert.equal(successful.writes[1].data.acknowledgmentPreference,"in_app");
  assert.deepEqual(successful.writes[1].data.allocations,{create:{id:"alloc-1",fundKey:"offering",amountCents:2500,givingRecordId:"gift-1"}});
  const guestDraft: ContributionDraft = {...draft, donorKind:"non_app", userId:null, donorName:"Synthetic Guest", donorEmail:"guest@example.test", acknowledgmentPreference:"none"};
  const guest = fake();
  await commitConfirmedEmailGift(guest.tx,{...base,draft:guestDraft});
  assert.equal(guest.writes[0].data.userId,null);
  assert.equal(guest.writes[1].data.acknowledgmentPreference,"none");
  const ledger = { idempotencyKey:"old",method:"zelle",reference:"# 1234567890",amountCents:100,givenOn:"2024-01-01",donorName:"Other",userId:null };
  for (const options of [{existing:[ledger]},{existing:[{...ledger,idempotencyKey:draft.idempotencyKey, reference:null}]},{legacy:[{...ledger,reference:null,amount:25,amountCents:null,givenOn:"2027-01-01",donorName:receipt.donorName}]},{intent:true},{memberMissing:true}]) {
    const blocked = fake(options);
    await assert.rejects(commitConfirmedEmailGift(blocked.tx,base));
    assert.equal(blocked.writes.length,0);
  }
  const wrongGuest = fake({guestEmailMatches:true});
  await assert.rejects(commitConfirmedEmailGift(wrongGuest.tx,{...base,draft:guestDraft}),/app account/);
  assert.equal(wrongGuest.writes.length,0);
  // Failed audit is propagated to the real caller's transaction, which rolls back all writes.
  const failure = fake({failAudit:true});
  await assert.rejects(commitConfirmedEmailGift(failure.tx,base),/synthetic audit failure/);
  console.log("finance-email-record.test.ts OK (mock transaction only; no database or network)");
}
run().catch(error=>{console.error(error);process.exitCode=1});
