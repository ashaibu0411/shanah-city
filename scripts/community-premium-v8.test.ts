import { readFileSync } from "node:fs";
import path from "node:path";
import {
  isConfirmedCommunityQaAuthorEmail,
  isConfirmedCommunityQaContent,
} from "../src/lib/community-qa-content";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

assert(
  isConfirmedCommunityQaContent({
    author: "QA Member A",
    content: "Synthetic worship clip for Community highlights (QA only).",
    mediaUrl: "/uploads/community/videos/qa-v5-synthetic-clip.mp4",
  }),
  "synthetic clip should be excluded",
);

assert(
  isConfirmedCommunityQaContent({
    author: "QA Member A",
    content: "Synthetic testimony — grateful for the week.",
  }),
  "QA author plus synthetic testimony should be excluded",
);

assert(
  isConfirmedCommunityQaContent({
    author: "Jordan Lee",
    content: "Worship night snapshot (synthetic QA asset).",
    mediaUrl: "/uploads/community/images/qa-v5-synthetic-worship-photo.jpg",
  }),
  "synthetic media path should be excluded even with another name",
);

assert(
  !isConfirmedCommunityQaContent({
    author: "Jordan Lee",
    content: "Grateful for worship this week and the people who served.",
  }),
  "a genuine gratitude post must stay visible",
);

assert(
  !isConfirmedCommunityQaContent({
    author: "QA Member A",
    content: "Please pray for my family this week.",
  }),
  "a display name alone must not hide a post",
);

assert(isConfirmedCommunityQaAuthorEmail("person@shanah-city-qa.invalid"), "qa email domain");
assert(!isConfirmedCommunityQaAuthorEmail("member@shanahcity.org"), "church email stays allowed");

const css = readFileSync(
  path.join(process.cwd(), "src/app/community/community-premium-v8.css"),
  "utf8",
);
assert(!css.includes("#1877f2"), "v8 css must not use Facebook blue");
assert(!css.includes("#dd2a7b"), "v8 css must not use the Instagram gradient");
assert(css.includes("#c45d3e"), "v8 css uses Shanah clay");
assert(css.includes("#10264a"), "v8 css uses Shanah navy");

console.log("community premium v8 checks passed");
