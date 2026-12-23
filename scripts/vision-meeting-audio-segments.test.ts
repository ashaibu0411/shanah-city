import assert from "node:assert/strict";
import {
  callAskShepherdTranscription,
  resetAskShepherdAiFetchForTests,
  setAskShepherdAiFetchForTests,
} from "../src/lib/ask-shepherd-ai-server";
import { MAX_TRANSCRIPTION_BYTES, MAX_MEETING_TRANSCRIPT_CHARS } from "../src/lib/vision-meeting-policy";
import { visionMeetingTranscriptionParts } from "../src/lib/vision-meeting-audio-segments";
import { generateVisionMeetingDraft, transcribeVisionMeetingAudio } from "../src/lib/vision-meeting-ai";

function makeWave(minutes: number, bits = 8, sampleRate = 8000) {
  const frameBytes = bits / 8;
  const length = minutes * 60 * sampleRate * frameBytes;
  const bytes = Buffer.alloc(44 + length, bits === 8 ? 128 : 0);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(sampleRate, 24);
  bytes.writeUInt32LE(sampleRate * frameBytes, 28);
  bytes.writeUInt16LE(frameBytes, 32);
  bytes.writeUInt16LE(bits, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(length, 40);
  // Deterministic sample markers near each ten-minute boundary, not speech.
  for (let frame = 0; frame < length / frameBytes; frame += sampleRate * 60) {
    for (let j = 0; j < 80; j++) bytes[44 + frame * frameBytes + j] = j;
  }
  return bytes;
}

const asWave = (bytes: Buffer) => ({ bytes, contentType: "audio/wav", fileName: "fixture.wav" });

async function main() {
  process.env.ASK_SHEPHERD_AI_API_KEY = "isolated-test-key";
  process.env.ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED = "1";
  process.env.ASK_SHEPHERD_AI_RETRIES = "0";
  delete process.env.ASK_SHEPHERD_AI_TRANSCRIBE_MODEL;
  for (const minutes of [30, 60, 120]) {
    const input = makeWave(minutes);
    let total = 44;
    let count = 0;
    for (const part of visionMeetingTranscriptionParts(asWave(input))) {
      count++;
      assert.ok(part.bytes.length <= MAX_TRANSCRIPTION_BYTES);
      assert.equal(part.bytes.readUInt32LE(4) + 8, part.bytes.length);
      const data = part.bytes.subarray(44, 44 + part.bytes.readUInt32LE(40));
      assert.ok(data.equals(input.subarray(total, total + data.length)), "no lost or duplicated samples");
      total += data.length;
    }
    assert.equal(total, input.length);
    assert.ok(count >= minutes / 10);
    // Use the real production transcription adapter with an isolated provider mock.
    let calls = 0;
    setAskShepherdAiFetchForTests(async (_url, init) => {
      assert.ok(init?.body instanceof FormData);
      const form = init.body;
      assert.equal(form.get("model"), "gpt-transcribe");
      assert.equal(form.get("response_format"), "json");
      assert.equal(form.get("chunking_strategy"), "auto");
      const file = form.get("file");
      assert.ok(file instanceof Blob && file.size <= MAX_TRANSCRIPTION_BYTES);
      calls++;
      return new Response(JSON.stringify({ text: "Synthetic transcript part " + calls }));
    });
    const result = await transcribeVisionMeetingAudio(asWave(input));
    assert.equal(calls, count);
    assert.equal(result.transcript, Array.from({ length: count }, (_, i) => "Synthetic transcript part " + (i + 1)).join("\n\n"));
  }
  // High bitrate: the byte cap, not just the duration cap, must force splitting.
  const highRate = makeWave(12, 16, 48000);
  let bytesChecked = 44;
  for (const part of visionMeetingTranscriptionParts(asWave(highRate))) {
    assert.ok(part.bytes.length <= MAX_TRANSCRIPTION_BYTES);
    const data = part.bytes.subarray(44, 44 + part.bytes.readUInt32LE(40));
    assert.ok(data.equals(highRate.subarray(bytesChecked, bytesChecked + data.length)));
    bytesChecked += data.length;
  }
  assert.equal(bytesChecked, highRate.length);
  const broken = makeWave(1);
  broken.writeUInt32LE(broken.length + 100, 40);
  assert.throws(() => [...visionMeetingTranscriptionParts(asWave(broken))], /complete supported PCM WAV/);
  const compressed = { bytes: Buffer.alloc(MAX_TRANSCRIPTION_BYTES + 1), fileName: "fixture.webm", contentType: "audio/webm" };
  setAskShepherdAiFetchForTests(async () => { throw new Error("Unexpected provider call"); });
  await assert.rejects(transcribeVisionMeetingAudio(compressed), /too large for safe transcription/);
  const oversized = await callAskShepherdTranscription(compressed);
  assert.equal(oversized.ok, false);
  if (!oversized.ok) assert.equal(oversized.logHint, "transcription_file_size_out_of_bounds");
  let calls = 0;
  setAskShepherdAiFetchForTests(async () => {
    calls++;
    return calls === 2 ? new Response("test failure", { status: 400 }) : new Response(JSON.stringify({ text: "part one" }));
  });
  await assert.rejects(transcribeVisionMeetingAudio(asWave(makeWave(30))), /part 2.*No partial transcript/);
  assert.equal(calls, 2);
  const draftInput = { transcript: "a".repeat(MAX_MEETING_TRANSCRIPT_CHARS + 1), meetingTitle: "Synthetic", meetingOn: "2026-12-22", knownMinistries: [] };
  await assert.rejects(generateVisionMeetingDraft(draftInput), /analysis capacity/);
  setAskShepherdAiFetchForTests(async () => new Response(JSON.stringify({ text: "a".repeat(MAX_MEETING_TRANSCRIPT_CHARS + 1) })));
  await assert.rejects(transcribeVisionMeetingAudio(asWave(makeWave(1))), /transcript_too_long/);
  setAskShepherdAiFetchForTests(async () => new Response(JSON.stringify({ choices: [{ finish_reason: "length", message: { content: "{}" } }] })));
  await assert.rejects(generateVisionMeetingDraft({ ...draftInput, transcript: "A synthetic decision" }), /incomplete_structured_response/);
  const fullTranscript = "a".repeat(MAX_MEETING_TRANSCRIPT_CHARS - 25) + " Last decision: approve.";
  const structured = {
    minutesMarkdown: "Minutes from full synthetic transcript", executiveSummary: "Approved.",
    ministrySummaries: [], ministries: ["operations"], decisions: ["Approve final decision"],
    recommendations: [], outstandingQuestions: [], followUpItems: [],
    actionItems: [{ title: "Prepare checklist", detail: "Prepare", suggestedOwnerName: "", suggestedDueDate: "", ministryKey: "operations", priority: "medium" }],
  };
  setAskShepherdAiFetchForTests(async (_url, init) => {
    const request = JSON.parse(String(init?.body));
    assert.ok(request.messages[1].content.endsWith(fullTranscript), "late decisions must reach the draft model");
    assert.equal(request.max_tokens, 4096);
    return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(structured) } }] }));
  });
  const draft = await generateVisionMeetingDraft({ ...draftInput, transcript: fullTranscript });
  assert.equal(draft.transcript, fullTranscript);
  assert.deepEqual(draft.decisions, structured.decisions);
  assert.deepEqual(draft.actionItems, structured.actionItems);
  console.log("vision-meeting-audio-segments.test.ts OK (synthetic frames and mocked provider only)");
}

main().finally(resetAskShepherdAiFetchForTests).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
