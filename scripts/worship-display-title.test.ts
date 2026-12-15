import assert from "node:assert/strict";
import { worshipServiceDisplayTitle } from "../src/lib/worship-display-title";

assert.equal(
  worshipServiceDisplayTitle({ title: "Saturday Prayer & Worship", serviceDate: "2026-12-19" }),
  "Saturday Prayer & Worship",
);

assert.equal(
  worshipServiceDisplayTitle({ title: "  ", serviceDate: "2026-12-19", serviceType: "special" }),
  "Saturday Worship",
);

assert.equal(
  worshipServiceDisplayTitle({ title: null, serviceDate: "2026-12-21", serviceType: "sunday" }),
  "Sunday Service",
);

assert.equal(
  worshipServiceDisplayTitle({ title: "", serviceDate: "2026-12-18" }),
  "Friday Worship",
);

console.log("worship-display-title.test.ts OK");
