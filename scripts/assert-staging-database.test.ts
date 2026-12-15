import assert from "node:assert/strict";
import { assertStagingDatabaseUrl } from "./lib/assert-staging-database";

assert.throws(() => assertStagingDatabaseUrl(""), /missing/);
assert.throws(
  () => assertStagingDatabaseUrl("postgresql://user:pass@ep-prod-example.neon.tech/neondb"),
  /not shanah-city-staging/,
);
assert.throws(
  () =>
    assertStagingDatabaseUrl(
      "postgresql://user:pass@ep-shy-math-aujxfhs0.neon.tech/neondb?project=red-surf-98807264",
    ),
  /production/i,
);
assert.doesNotThrow(() =>
  assertStagingDatabaseUrl(
    "postgresql://user:pass@ep-soft-flower-b89de4t0-pooler.c-14.us-east-1.aws.neon.tech/neondb",
  ),
);

console.log("assert-staging-database.test.ts OK");
