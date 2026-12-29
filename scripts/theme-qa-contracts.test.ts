import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import "./vision-document-format.test";
import "./senior-pastor-workspaces.test";
import "./leader-report-scope.test";

const root = process.cwd();
const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");
const layout = readFileSync(path.join(root, "src/app/layout.tsx"), "utf8");
const nav = readFileSync(path.join(root, "src/components/app/MobileNav.tsx"), "utf8");
const kids = readFileSync(path.join(root, "src/components/kids/kids-workspace.css"), "utf8");
const finance = readFileSync(path.join(root, "src/components/finance-team/finance-workspace.css"), "utf8");

const lightAt = css.indexOf("html:not(.dark) body[data-shell=\"mobile\"] nav.app-mobile-bottom-nav.app-mobile-bottom-nav--dock.app-mobile-bottom-nav--dock");
const darkAt = css.indexOf("html.dark body[data-shell=\"mobile\"] nav.app-mobile-bottom-nav.app-mobile-bottom-nav--dock.app-mobile-bottom-nav--dock");
assert.ok(lightAt > 0 && css.indexOf("background: #f8f5ef !important;") > lightAt);
assert.ok(darkAt > lightAt && css.indexOf("background: #10264a !important;") > darkAt);
assert.match(css, /color: #c9a66b !important;/);
assert.match(css, /color: #f4efe4 !important;/);
assert.match(css, /--color-ink-soft: #5e646d;/);
const theme = readFileSync(path.join(root, "src/lib/theme.ts"), "utf8");
assert.match(layout, /background: "#f8f7f4"/);
assert.match(layout, /html\.dark body\{background:#0c111b!important;color:#f7f5f0!important\}/);
assert.match(layout, /APP_THEME_STORAGE_KEY/);
assert.match(theme, /shanah-app-theme/);
assert.match(nav, /env\(safe-area-inset-bottom\)/);
assert.match(nav, /mobile-nav-icon-shell/);
assert.match(nav, /rounded-full bg-red-500/);
assert.match(kids, /--kids-bg: #221f23;/);
assert.match(kids, /--kids-primary: #674451;/);
assert.match(kids, /--kids-hero-bg: #ebe3e5;/);
assert.match(kids, /--kids-cream: #f7f4f5;/);
assert.match(finance, /--fin-navy: #1a2240;/);
assert.match(finance, /#c9a66b/);

console.log("theme-qa-contracts.test.ts OK");
