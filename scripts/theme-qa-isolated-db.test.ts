import assert from "node:assert/strict";
import { createIsolatedPrismaStub } from "../src/lib/db-isolated-stub";

async function main() {
  const stub = createIsolatedPrismaStub();
  const rows = await stub.user.findMany();
  assert.deepEqual(rows, []);
  assert.equal(await stub.user.findUnique({ where: { id: "missing" } }), null);
  assert.equal(await stub.user.count(), 0);
  const created = await stub.user.create({ data: { name: "Synthetic" } });
  assert.equal(created.id, "theme-qa-synthetic");
  assert.equal((created as { name?: string }).name, "Synthetic");
  console.log("theme-qa-isolated-db.test.ts OK");
}

main();
