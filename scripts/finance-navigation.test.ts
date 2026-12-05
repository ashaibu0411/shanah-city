import assert from "node:assert/strict";
import { resolvePageBackLink } from "../src/lib/page-back-navigation";

assert.equal(resolvePageBackLink("/finance"), null);
assert.deepEqual(resolvePageBackLink("/finance/record"), { href: "/finance", label: "Back to Finance" });
assert.deepEqual(resolvePageBackLink("/finance/covenant"), { href: "/finance", label: "Back to Finance" });
assert.deepEqual(resolvePageBackLink("/finance/donors"), { href: "/finance", label: "Back to Finance" });
assert.deepEqual(resolvePageBackLink("/covenant"), { href: "/give", label: "Back to giving" });
assert.notEqual(resolvePageBackLink("/finance/record")?.href, "/");

console.log("finance-navigation.test.ts OK");
