import assert from "node:assert/strict";
import { greetingFirstName, premiumV4HomeGreeting } from "../src/lib/home-premium-v4";

const blocked = greetingFirstName("man");
assert.equal(blocked, null);

const preferred = greetingFirstName("man", "Abena Mensah");
assert.equal(preferred, "Abena");

const display = greetingFirstName("Kwame Boateng", "man");
assert.equal(display, "Kwame");

assert.equal(greetingFirstName("user", "test", "guest"), null);
assert.equal(premiumV4HomeGreeting("man").includes(","), false);
assert.match(premiumV4HomeGreeting("Sarah"), /^Good (morning|afternoon|evening), Sarah$/);

console.log("home greeting name checks passed");
