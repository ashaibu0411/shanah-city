import assert from "node:assert/strict";
import {
  CHOIR_PREPARATION_ITEMS,
  type ChoirPreparationItemId,
} from "../src/lib/choir-group-constants";

const EXPECTED_IDS: ChoirPreparationItemId[] = ["listen", "practice", "notes", "availability"];

assert.deepEqual(
  CHOIR_PREPARATION_ITEMS.map((item) => item.id),
  EXPECTED_IDS,
  "Preparation checklist IDs must stay listen|practice|notes|availability for persistence compatibility",
);

for (const item of CHOIR_PREPARATION_ITEMS) {
  assert.ok(item.label.trim().length > 0, `label required for ${item.id}`);
}

console.log("choir-preparation-items.test.ts OK");
