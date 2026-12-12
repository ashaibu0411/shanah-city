import assert from "node:assert/strict";
import { syntheticMemberBlocked } from "../src/lib/synthetic-account-guard";

const production = { databaseUrl: "postgresql://user:pass@ep-young-glade-auv3jgsb.example/neondb", vercelEnv: "production" };
assert.equal(syntheticMemberBlocked("premium-v4-qa-a@shanah-city-qa.invalid", production), true);
assert.equal(syntheticMemberBlocked("qa-connect@example.invalid", production), true);
assert.equal(syntheticMemberBlocked("member@gmail.com", production), false);
assert.equal(syntheticMemberBlocked("premium-v4-qa-a@shanah-city-qa.invalid", { databaseUrl: "postgresql://localhost/isolated", vercelEnv: "preview", syntheticDatabase: "isolated" }), false);
assert.equal(syntheticMemberBlocked("premium-v4-qa-a@shanah-city-qa.invalid", { databaseUrl: "postgresql://localhost/isolated", vercelEnv: "production" }), true);
console.log("synthetic account guard ok");
