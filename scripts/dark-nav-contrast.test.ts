import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
const lightAt = css.indexOf("html:not(.dark) body[data-shell=\"mobile\"] nav.app-mobile-bottom-nav.app-mobile-bottom-nav--dock.app-mobile-bottom-nav--dock");
const darkAt = css.indexOf("html.dark body[data-shell=\"mobile\"] nav.app-mobile-bottom-nav.app-mobile-bottom-nav--dock.app-mobile-bottom-nav--dock");
const paper = css.indexOf("background: #f8f5ef !important;");
const navy = css.indexOf("background: #10264a !important;");
assert.ok(lightAt > 0 && paper > lightAt, "light dock keeps the paper background");
assert.ok(darkAt > lightAt && navy > darkAt, "dark dock is declared after the light dock");
assert.match(css, /color: #c9a66b !important;/);
assert.match(css, /color: #f4efe4 !important;/);
assert.doesNotMatch(css.slice(darkAt), /background: #f8f5ef !important;/);

const layout = readFileSync(path.join(process.cwd(), "src/app/layout.tsx"), "utf8");
assert.match(css, /--color-ink-soft: #5e646d;/);
assert.match(css, /html:not\(\.dark\) :is\(\.text-night-400, \.text-night-500\)/);
assert.match(css, /\.text-slate-950/);
assert.match(css, /\.text-emerald-950/);
assert.match(css, /\.bg-slate-100/);
assert.match(layout, /html\.dark body\{background:#0c111b!important;color:#f7f5f0!important\}/);
assert.match(layout, /style=\{\{ background: "#f8f7f4", color: "#191c24" \}\}/);

console.log("dark-nav-contrast.test.ts OK");
