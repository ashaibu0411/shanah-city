/** Reading Layout V6: counseling widths, session selector, and scripture taps. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (file) => readFileSync(path.join(process.cwd(), file), "utf8");
const premium = read("src/components/marriage/marriage-counseling-premium.ts");
const panel = read("src/components/marriage/MarriageCounselorPremaritalProgramPanel.tsx");
const couple = read("src/components/marriage/MarriageCouplePremaritalProgramSection.tsx");
const layout = read("src/app/marriage/layout.tsx");
const scripture = read("src/components/marriage/MarriageScriptureText.tsx");
const css = read("src/app/marriage-counselor.css");
const curriculum = read("src/lib/marriage-premarital-eight-session-program.ts");
const guides = read("src/lib/marriage-premarital-session-guides.ts");

assert.match(premium, /page: "reading-page/);
assert.doesNotMatch(premium, /max-w-\[430px\]/);
assert.doesNotMatch(premium, /max-w-\[1280px\]/);
assert.doesNotMatch(premium, /counselorDashboardInset: "px-/);
assert.doesNotMatch(premium, /inset: "px-/);
assert.match(premium, /counselorDashboardPage:\s*"directory-page/);
assert.match(premium, /comparePage:\s*"directory-page/);
assert.doesNotMatch(premium, /bg-gradient-to-br/);

assert.match(panel, /id="marriage-session-select"/);
assert.match(panel, /Previous/);
assert.match(panel, /Next/);
assert.doesNotMatch(panel, /overflow-x-auto/);
assert.match(panel, /MarriageScriptureText/);
assert.match(couple, /id="couple-session-select"/);
assert.match(layout, /MarriageScriptureShell/);
assert.match(scripture, /openScripture/);
assert.match(css, /font-size:\s*1rem;/);
assert.match(css, /\.marriage-c3m-session-selector/);
assert.match(curriculum, /session-1-foundations/);
assert.match(curriculum, /Genesis 2:24/);
assert.match(guides, /Practical in-session exercise/);

console.log("marriage-reading-v6.test.mjs: OK");
