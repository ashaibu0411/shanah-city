import assert from "node:assert/strict";
import { automaticGiver, canConfirmEmailGift, confirmedEmailDraft, emailGiftHasDuplicate, emailReceiptKey, EMAIL_CONFIRM_ACTIONS, freshReceipt, parseEmailConfirmation } from "../src/lib/finance-team/giving-email-confirmation";
import { buildGiverIdentities, noticeKey, previewGiverMatches } from "../src/lib/finance-team/giving-email-matching";
import { chooseAcknowledgment } from "../src/lib/finance-team/acknowledgments";
import { allowsFinanceAction, type FinanceRole } from "../src/lib/finance-team/roles";
import { validateContributionDraft } from "../src/lib/finance-team/entry";
import type { PaymentNotice } from "../src/lib/finance-team/giving-email";

const now = new Date("2027-01-15T20:00:00Z");
const receipt: PaymentNotice = { method: "cashapp", donorName: "Synthetic Member", reference: "D-TEST000100", amountCents: 3000, feeCents: 93, noticeDate: "2027-01-03", suggestedFund: "offering", reportedStatus: "Complete" };
const identities = buildGiverIdentities([{ id: "one", name: "Synthetic Member", email: "synthetic@example.test" }, { id: "two", name: "Alternate Member" }], [{ id: "guest", donorName: "Previous Guest", donorEmail: "guest@example.test" }]);
const match = (previewGiverMatches([receipt], identities, []) as Extract<ReturnType<typeof previewGiverMatches>, {status:"ready"}>).matches[0];
const member = identities.find(row => row.id === "member:one")!;
assert.equal(automaticGiver(match)?.id, member.id);
assert.equal(automaticGiver({...match, status:"review"}), null);
assert.equal(automaticGiver({...match, more:true}), null);
assert.equal(automaticGiver({...match, duplicate:{status:"reference_found", count:1}}), null);
assert.equal(automaticGiver({...match, suggestions:[{id:"guest:guest", kind:"guest", name:"Guest", contactHint:""}]}), null);
for (const roles of [["director"], ["entry"], ["reviewer"], ["reviewer","entry"], ["counter"], []] as FinanceRole[][]) {
  const allowed = canConfirmEmailGift(action => allowsFinanceAction({ roles, isAdmin:false, action }));
  assert.equal(allowed, roles.includes("director"));
}
assert.equal(canConfirmEmailGift(action => allowsFinanceAction({roles: [], isAdmin:false, isSeniorPastor:true, action})), true);
assert.equal(canConfirmEmailGift(action => allowsFinanceAction({roles: ["director"], isAdmin:false, reconcileDenies:["finance.deny.reconcile_approve"], action})), false);
for (const denied of EMAIL_CONFIRM_ACTIONS) assert.equal(canConfirmEmailGift(action => action !== denied), false);
const raw = { month:"2027-01", notice:receipt, givenOn:"2027-01-03", fundKey:"offering", giverId:member.id, giverName:member.name, paymentConfirmed:true, identityConfirmed:true };
const input = parseEmailConfirmation(raw, now);
for (const invalid of [{ paymentConfirmed:false }, { identityConfirmed:false }, { givenOn:"2026-12-31" }, { givenOn:"2027-01-32" }, { givenOn:"2027-02-01" }, { month:"2026-12" }, { fundKey:"" }, { notice:{...receipt,amountCents:-1} }]) {
  assert.throws(() => parseEmailConfirmation({...raw,...invalid},now));
}
assert.equal(freshReceipt(input,{candidates:[receipt],incomplete:false}),receipt);
for (const scan of [{candidates:[{...receipt,amountCents:100}],incomplete:false},{candidates:[],incomplete:false},{candidates:[receipt],incomplete:true},{candidates:[receipt,receipt],incomplete:false}]) assert.throws(() => freshReceipt(input,scan));
const draft = confirmedEmailDraft(input,receipt,match,member);
assert.equal(draft.userId,"one");
assert.equal(draft.amountCents,3000);
assert.equal(draft.reference,receipt.reference);
assert.equal(draft.idempotencyKey,emailReceiptKey({...receipt,reference:"# "+receipt.reference.toLowerCase()}));
assert.equal(draft.acknowledgmentPreference,"in_app");
assert.equal(validateContributionDraft(draft),null);
assert.ok(validateContributionDraft({...draft,allocations:[{fundKey:"invalid",amountCents:3000}]}));
assert.equal(chooseAcknowledgment({donorKind:"member",preference:"in_app",hasEmail:true,smsAllowed:true,activeApp:false,whatsAppAllowed:true}).channel,"in_app");
const guest = identities.find(row => row.id === "guest:guest")!;
const guestDraft = confirmedEmailDraft({...input,giverId:guest.id,giverName:guest.name},receipt,match,guest);
assert.equal(guestDraft.userId,null); assert.equal(guestDraft.acknowledgmentPreference,"none");
assert.equal(chooseAcknowledgment({donorKind:"non_app",preference:"none",hasEmail:true,smsAllowed:true,whatsAppAllowed:true}).channel,"none");
assert.throws(() => confirmedEmailDraft(input,receipt,match,null));
assert.throws(() => confirmedEmailDraft({...input,giverName:"Different person"},receipt,match,member));
for (const status of ["reference_found","possible_existing"] as const) assert.throws(() => confirmedEmailDraft(input,receipt,{...match,duplicate:{status,count:1}},member));
assert.throws(() => confirmedEmailDraft({...input,giverId:"non-app",giverName:receipt.donorName},receipt,match,null));
const unmatched = {...match,status:"unmatched" as const,suggestions:[]};
assert.equal(confirmedEmailDraft({...input,giverId:"non-app",giverName:receipt.donorName},receipt,unmatched,null).acknowledgmentPreference,"none");
const row = { method:"Cash App",reference:"# "+receipt.reference.toLowerCase(),amountCents:100,givenOn:"2025-01-01",donorName:"Other",userId:null };
assert.equal(emailGiftHasDuplicate(receipt,draft,[row]),true);
assert.equal(emailGiftHasDuplicate(receipt,draft,[{...row,method:"zelle"}]),false);
assert.equal(emailGiftHasDuplicate(receipt,draft,[{...row,reference:null,amountCents:3000,givenOn:"2027-01-04",userId:"one"}]),true);
assert.equal(emailGiftHasDuplicate(receipt,{...draft,givenOn:"2027-01-10"},[{...row,reference:null,amountCents:3000,givenOn:"2027-01-10",userId:"one"}]),true);
assert.equal(emailGiftHasDuplicate(receipt,draft,[{...row,reference:"D-OTHER000",givenOn:"2027-01-03",amountCents:3000}]),false);
assert.equal(noticeKey(receipt),match.key);
console.log("finance-email-confirmation.test.ts OK (synthetic inputs only)");
