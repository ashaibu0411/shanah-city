import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const schema = readFileSync("prisma/schema.prisma", "utf8");
assert.match(schema, /model MiracleWallRequest/);
assert.match(readFileSync("src/lib/form-notification-types.ts", "utf8"), /miracle_wall_request/);
console.log("miracle-wall-feature.test.ts OK");