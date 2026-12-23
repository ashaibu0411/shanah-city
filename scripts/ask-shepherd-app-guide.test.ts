import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { APP_GUIDES, APP_GUIDE_CAPABILITIES, answerAppGuide, matchAppGuides, isAppGuideRequest, renderAppGuide, type AppGuideCapability } from "../src/lib/ask-shepherd-app-guide";
import { isAppGuidePath } from "../src/lib/ask-shepherd-guide-links";
const member = new Set<AppGuideCapability>(["member"]);
const manager = new Set<AppGuideCapability>(["member", "finance", "covenantRead", "covenantManage"]);
assert.equal(APP_GUIDES.length, new Set(APP_GUIDES.map(g => g.id)).size);
assert.ok(new Set(APP_GUIDES.map(g => g.workspace)).size >= 15);
for (const guide of APP_GUIDES) {
  assert.ok(APP_GUIDE_CAPABILITIES.includes(guide.capability));
  assert.ok(isAppGuidePath(guide.path));
  assert.ok(existsSync(guide.source), guide.source);
  assert.ok(guide.steps.length >= 3, guide.id);
  assert.ok(matchAppGuides(guide.phrases[0]).some(g => g.id === guide.id), guide.id);
  assert.match(renderAppGuide(guide), /1\. /);
  if (guide.capability !== "member") {
    assert.doesNotMatch(answerAppGuide(guide.phrases[0], member), /\[Open /, guide.id);
  }
}
const request = "How do I enroll someone as a Covenant Partner?";
assert.ok(isAppGuideRequest(request, "general"));
assert.match(answerAppGuide(request, manager), /Confirm commitment/);
assert.match(answerAppGuide(request, manager), /amount starts blank/);
assert.match(answerAppGuide(request, manager), /\/finance\/covenant\?tab=partners/);
assert.match(answerAppGuide(request, member), /additional workspace permission/);
assert.doesNotMatch(answerAppGuide(request, new Set(["member", "covenantRead"])), /Confirm commitment|\[Open /);
assert.ok(!isAppGuideRequest("How can we grow Covenant Partners spiritually?", "general"));
assert.ok(!isAppGuideRequest("How do I help a ministry team resolve conflict?", "general"));
assert.ok(isAppGuideRequest("Help me use the app", "general"));
assert.ok(isAppGuideRequest("What are my options?", "app-guide"));
assert.match(answerAppGuide("How can I teleport into a database?", member), /won't guess/);
assert.doesNotMatch(answerAppGuide("Show me all app guide areas", member), /Finance|Administration|Meeting Library/);
assert.match(answerAppGuide("How do I edit shortcuts?", member), /Edit shortcuts/);
assert.match(answerAppGuide("How do I view Sunday count?", new Set(["member", "financeCount"])), /Submit count/);
assert.equal(isAppGuidePath("/finance?sample=1"), false);
assert.equal(isAppGuidePath("//evil.example"), false);
assert.equal(isAppGuidePath("/api/finance/covenant"), false);
assert.equal(isAppGuidePath("/finance/covenant?tab=partners&member=1"), false);
const counter = new Set<AppGuideCapability>(["finance", "financeCount", "member"]);
assert.match(answerAppGuide("How do I submit a Sunday count?", counter, true), /Submit count/);
assert.doesNotMatch(answerAppGuide(request, counter, true), /Confirm commitment|\[Open /);
assert.doesNotMatch(answerAppGuide("How do I edit shortcuts?", counter, true), /Edit shortcuts|\[Open /);
assert.doesNotMatch(answerAppGuide("What are my options?", counter, true), /Member app|Administration|Covenant Partners/);
console.log("ask-shepherd-app-guide.test.ts OK (" + APP_GUIDES.length + " reviewed workflows)");
