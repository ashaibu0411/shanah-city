import assert from "node:assert/strict";
import { mobilePrimaryNavTabs } from "../src/lib/mobile-primary-nav-tabs";

const hrefs = mobilePrimaryNavTabs.map((tab) => tab.href);
assert.deepEqual(hrefs, ["/", "/featured", "/devotions", "/live"]);
assert.equal(mobilePrimaryNavTabs.length, 4);

console.log("mobile-primary-nav-tabs.test.ts OK");
