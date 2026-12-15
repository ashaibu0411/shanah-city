import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { worshipStudioTabs } from "../src/lib/worship-studio-nav";
import { SHANAH_WORSHIP_GROUP_ID } from "../src/lib/choir-group-constants";

const tabs = worshipStudioTabs(SHANAH_WORSHIP_GROUP_ID);
assert.deepEqual(
  tabs.map((tab) => tab.label),
  ["Home", "Music", "Schedule", "Connect", "More"],
);

const shell = readFileSync("src/components/groups/choir/studio-shell/WorshipStudioShell.tsx", "utf8");
assert.match(shell, /Back to Shanah City/);
assert.match(shell, /worship-studio-tabs/);

const css = readFileSync("src/components/groups/choir/studio-shell/worship-studio-shell.css", "utf8");
assert.match(css, /#142238/);
assert.match(css, /#20252C|#20252c/i);
assert.match(css, /#FAF9F6|#faf9f6/i);
assert.match(css, /#B49A68|#b49a68/i);
assert.match(css, /#32634F|#32634f/i);
assert.match(css, /html\.dark/);
assert.match(css, /safe-area-inset/);

console.log("worship-studio-shell.test.ts OK");
