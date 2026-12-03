import assert from "node:assert/strict";
import { isArchivedDevotionRecording } from "../src/lib/devotion-utils";

const base = {
  published: true,
  publishAt: null,
  audioUrl: "/api/devotions/audio/recording/abc",
  audioName: "Sunday reading.mp3",
};

assert.equal(isArchivedDevotionRecording(base), true);
assert.equal(isArchivedDevotionRecording({ ...base, audioName: "AI-generated narration" }), true);
assert.equal(isArchivedDevotionRecording({ ...base, audioUrl: "" }), false);
assert.equal(isArchivedDevotionRecording({ ...base, audioUrl: undefined }), false);
assert.equal(isArchivedDevotionRecording({ ...base, published: false }), false);
assert.equal(isArchivedDevotionRecording({ ...base, publishAt: "2999-01-01T00:00:00.000Z" }), false);
assert.equal(isArchivedDevotionRecording({ ...base, audioUrl: "blob:http://localhost/voice" }), false);
assert.equal(isArchivedDevotionRecording({ ...base, audioUrl: "data:audio/wav;base64,AAA" }), false);
assert.equal(isArchivedDevotionRecording({ ...base, audioName: "Device narration" }), false);
assert.equal(isArchivedDevotionRecording({ ...base, audioName: "Text-to-speech" }), false);

console.log("devotion recording archive checks passed");
