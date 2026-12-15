import assert from "node:assert/strict";
import { worshipSearchMatches, worshipSearchMatchesAny } from "../src/lib/choir-search-match";

assert.equal(worshipSearchMatches("Saturday Prayer", "s"), true);
assert.equal(worshipSearchMatches("Saturday Prayer", "sa"), true);
assert.equal(worshipSearchMatches("Saturday Prayer", "pr"), true);
assert.equal(worshipSearchMatches("Saturday Prayer", "x"), false);
assert.equal(worshipSearchMatches("Way Maker", "w"), true);
assert.equal(worshipSearchMatchesAny(["Alto stem", "Jordan"], "a"), true);
assert.equal(worshipSearchMatchesAny(["Alto stem", "Jordan"], "jo"), true);
assert.equal(worshipSearchMatches("", "a"), false);
assert.equal(worshipSearchMatches("Hello", ""), false);

console.log("worship-search-match.test.ts OK");
