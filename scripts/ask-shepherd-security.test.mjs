/**
 * Static checks: Ask Shepherd API routes authenticate with session.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const apiRoot = join(root, "src/app/api/leadership/ask-shepherd");

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (name === "route.ts") out.push(p);
  }
  return out;
}

const routes = walk(apiRoot);
assert.ok(routes.length >= 4, "expected Ask Shepherd API routes");

for (const file of routes) {
  const src = readFileSync(file, "utf8");
  const rel = file.replace(root + "\\", "").replace(root + "/", "");
  assert.ok(
    src.includes("getUserFromSession") || src.includes("requireAskShepherdApiRequest"),
    `${rel} must authenticate`,
  );
  assert.ok(src.includes("SESSION_COOKIE") || src.includes("requireAskShepherdApiRequest"), `${rel} must use session`);
}

const server = readFileSync(join(root, "src/lib/ask-shepherd-server.ts"), "utf8");
assert.match(server, /appendAskShepherdAudit/, "server should audit");

const ai = readFileSync(join(root, "src/lib/ask-shepherd-ai-server.ts"), "utf8");
assert.ok(!ai.includes("NEXT_PUBLIC_ASK_SHEPHERD"), "do not expose client env in AI adapter");

const members = readFileSync(join(apiRoot, "[departmentKey]/members/route.ts"), "utf8");
assert.match(members, /if \(!def\.temperamentDepartmentKey\) return NextResponse\.json\(\{ members: \[\] \}\)/, "general leadership cannot enumerate member profiles");
assert.match(server, /if \(!input\.department\.temperamentDepartmentKey\)[\s\S]{0,200}status: 403/, "general leadership cannot attach a member profile even with a forged API request");
for (const file of routes) {
  const src = readFileSync(file, "utf8");
  // Grant management has a stricter pastor-only gate rather than ordinary department access.
  if (src.includes("prisma.askShepherdAccessGrant.create") && src.includes("prisma.askShepherdAccessGrant.updateMany")) {
    assert.match(src, /assignments\.seniorPastorUserId === user\.id \|\| assignments\.associatePastorUserId === user\.id/);
    assert.match(src, /if \(!isPastor\)[\s\S]{0,200}status: 403/);
    assert.match(src, /departmentKey: def\.key, revokedAt: null/);
    assert.match(src, /departmentKey: def\.key,\s+grantedByUserId: user\.id/);
    assert.ok(src.indexOf("if (!isPastor)") < src.indexOf("prisma.askShepherdAccessGrant.updateMany"));
    assert.ok(src.indexOf("if (!isPastor)") < src.indexOf("prisma.askShepherdAccessGrant.create"));
  } else {
    assert.match(src, /resolveAskShepherdAccess\(user, def\)/, `${file} must check exact department authorization`);
  }
}

console.log(`ask-shepherd-security.test.mjs: OK (${routes.length} routes)`);
