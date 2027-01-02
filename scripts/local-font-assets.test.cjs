const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const root = path.resolve(__dirname, "..");
const fontDir = path.join(root, "public/fonts/shanah");
const manifest = JSON.parse(fs.readFileSync(path.join(fontDir, "manifest.json"), "utf8"));
const css = fs.readFileSync(path.join(root, "src/app/fonts.css"), "utf8");
assert.equal(manifest.length, 27);
const names = new Set(manifest.map(entry => entry.filename));
assert.equal(names.size, 27);
for (const entry of manifest) {
  assert.match(entry.filename, /^[a-z0-9-]+\.woff2$/);
  const bytes = fs.readFileSync(path.join(fontDir, entry.filename));
  assert.equal(bytes.subarray(0, 4).toString(), "wOF2");
  assert.equal(bytes.length, entry.bytes);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), entry.sha256, entry.filename);
  assert.ok(css.includes("/fonts/shanah/" + entry.filename), "Unused asset: " + entry.filename);
}
const urls = [...css.matchAll(/src:\s*url\(([^)]+)\)/g)].map(match => match[1]);
assert.ok(urls.length >= 27);
assert.ok(urls.every(url => url.startsWith("/fonts/shanah/") && names.has(path.basename(url))), "Font CSS must only reference checked-in assets");
assert.equal([...css.matchAll(/unicode-range:/g)].length, 32, "Preserve all existing subset declarations");
for (const family of ["Inter", "Figtree", "Cormorant Garamond", "League Spartan", "Great Vibes", "Bodoni Moda"]) assert.ok(css.includes("font-family:" + family + ";"));
for (const name of ["Inter", "Figtree", "Cormorant-Garamond", "League-Spartan", "Great-Vibes", "Bodoni-Moda"]) assert.match(fs.readFileSync(path.join(fontDir, "OFL-" + name + ".txt"), "utf8"), /SIL OPEN FONT LICENSE/i);
const remoteImports = [];
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(filename);
    else if (/\.[cm]?[jt]sx?$/.test(filename) && /next\/font\/google/.test(fs.readFileSync(filename, "utf8"))) remoteImports.push(path.relative(root, filename));
  }
}
walk(path.join(root, "src"));
assert.deepEqual(remoteImports.sort(), [], "Source files must not fetch Google Fonts during builds");
console.log("Local font assets: checksums, unicode ranges, licenses and offline source guard passed.");
