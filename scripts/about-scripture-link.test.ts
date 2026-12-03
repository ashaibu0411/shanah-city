import assert from "node:assert/strict";
import { planAboutScriptureLink, splitBeliefReferences } from "../src/lib/about-scripture";

const beliefs = [
  "Deuteronomy 6:4; Matthew 28:19",
  "John 1:1–14; Colossians 2:9",
  "Ephesians 2:8–9; Romans 10:9–10",
  "Acts 1:8; Acts 2:1–4",
  "1 Corinthians 12:7–11; 1 Corinthians 14:13, 26–33",
  "Acts 8:17; Acts 19:6; John 18:6",
  "Luke 22:19–20; 1 Corinthians 11:23–26",
  "1 Thessalonians 4:3; 2 Corinthians 3:18",
];

for (const line of beliefs) {
  const parts = splitBeliefReferences(line);
  assert.ok(parts.length >= 2, line);
  assert.equal(parts.join("; "), line);
  for (const part of parts) {
    const plan = planAboutScriptureLink(part);
    if (part.includes(",")) {
      assert.equal(plan.mode, "external", part);
    } else {
      assert.equal(plan.mode, "reader", part);
    }
  }
}

const ampc = planAboutScriptureLink("Romans 12:2", "AMPC");
assert.equal(ampc.mode, "external");
if (ampc.mode === "external") {
  assert.match(ampc.href, /version=AMPC/);
  assert.match(ampc.href, /Romans\+12%3A2|Romans%2012%3A2/);
}

for (const passage of ["John 3:3", "2 Corinthians 5:17", "Ephesians 2:10", "1 Peter 2:9", "Joel 2:25", "3 John 1:2", "2 Corinthians 3:18", "Romans 12:2"]) {
  assert.equal(planAboutScriptureLink(passage).mode, "reader", passage);
}

console.log("about scripture link checks passed");
