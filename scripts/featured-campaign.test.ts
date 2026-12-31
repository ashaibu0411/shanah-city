import assert from "node:assert/strict";
import { buildingCampaign } from "../src/lib/building-campaign";
import { featuredGiftAmount, featuredGiftCount, featuredGiftHref, featuredInvitation, featuredSmsHref, featuredWhatsAppHref } from "../src/lib/featured-campaign";

assert.equal(featuredGiftHref, "/give?category=building&amount=100");
assert.equal(featuredGiftAmount * featuredGiftCount, buildingCampaign.goal);
assert.equal(featuredGiftCount, 10_000);
assert.ok(featuredInvitation.includes(buildingCampaign.canonical));
assert.ok(featuredInvitation.includes("$100"));
const whatsapp = new URL(featuredWhatsAppHref);
assert.equal(whatsapp.origin, "https://wa.me");
assert.equal(whatsapp.pathname, "/");
assert.equal(whatsapp.searchParams.get("text"), featuredInvitation);
for (const apple of [false, true]) {
  const url = featuredSmsHref(apple);
  const prefix = apple ? "sms:&body=" : "sms:?body=";
  assert.ok(url.startsWith(prefix));
  assert.equal(decodeURIComponent(url.slice(prefix.length)), featuredInvitation);
}
console.log("featured-campaign.test.ts OK");
