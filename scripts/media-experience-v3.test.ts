import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

assert.match(read("src/lib/types.ts"), /"forYou" \| "live" \| "sermons" \| "clips"/);
assert.match(read("src/lib/media-clips-utils.ts"), /normalizeMediaTab/);
assert.match(read("src/app/globals.css"), /@import "\.\/media-experience-v3\.css";/);
assert.match(read("src/app/live/page.tsx"), /getChannelSermons/);
assert.doesNotMatch(read("src/components/media/MobileMediaHub.tsx"), /Back to Home/);
assert.match(read("src/components/media/MediaHub.tsx"), /dataset\.mediaHub = "v3"/);

console.log("media experience v3 guards OK");