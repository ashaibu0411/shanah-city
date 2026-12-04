import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

describe("reading layout v5", () => {
  it("defines one shared column for reading and directories", () => {
    const css = source("src/app/reading-layout.css");
    assert.match(css, /\.app-main \.reading-page[\s\S]*max-width:\s*760px/);
    assert.match(css, /\.app-main \.directory-page[\s\S]*max-width:\s*1120px/);
    assert.match(css, /\.app-main \.reading-page[\s\S]*padding-inline:\s*0/);
    assert.match(css, /field-sizing:\s*content/);
    assert.match(css, /data-no-autogrow/);
    assert.match(css, /min-height:\s*44px/);
    assert.match(css, /font-size:\s*16px/);
  });

  it("keeps the fasting booklet on the shared classes without dropping scripture links", () => {
    const day = source("src/app/fasting-prayer-2027/day/[day]/page.tsx");
    const index = source("src/app/fasting-prayer-2027/page.tsx");
    assert.match(day, /reading-page/);
    assert.match(day, /AboutScriptureCite/);
    assert.match(day, /AboutScriptureProvider/);
    assert.match(index, /directory-page/);
    assert.match(index, /AboutScriptureProvider/);
  });

  it("removes the devotion detail card wrapper", () => {
    const detail = source("src/components/devotions/DevotionDetail.tsx");
    assert.match(detail, /reading-page reading-prose/);
    assert.doesNotMatch(detail, /mobile-card mobile-premium-surface/);
    assert.doesNotMatch(detail, /<Card>/);
  });

  it("does not restyle the messaging composer", () => {
    const composer = source("src/components/chat/ChatComposer.tsx");
    const css = source("src/app/messages/messaging.css");
    assert.match(composer, /density === "messaging"/);
    assert.match(css, /--messaging-viewport-height/);
    assert.doesNotMatch(source("src/app/reading-layout.css"), /messages-hub-root[\s\S]*padding-inline:\s*0/);
  });
});
