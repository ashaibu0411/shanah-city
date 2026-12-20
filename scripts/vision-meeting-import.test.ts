import assert from "node:assert/strict";
import {
  extractActionItemsFromImportedText,
  extractMeetingImportText,
  inferMeetingImportFormat,
} from "@/lib/vision-meeting-import";

async function run() {
  assert.equal(inferMeetingImportFormat("meeting.txt", "text/plain"), "txt");
  assert.equal(inferMeetingImportFormat("meeting.vtt", "text/vtt"), "vtt");
  assert.equal(inferMeetingImportFormat("meeting.srt", "application/x-subrip"), "srt");
  assert.equal(inferMeetingImportFormat("meeting.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"), "docx");
  assert.equal(inferMeetingImportFormat("meeting.pdf", "application/pdf"), "pdf");

  const vttText = `WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nWelcome team\n\n00:00:02.500 --> 00:00:05.000\nDecision approved`;
  const parsedVtt = await extractMeetingImportText({
    bytes: Buffer.from(vttText, "utf8"),
    fileName: "sample.vtt",
    contentType: "text/vtt",
  });
  assert.equal(parsedVtt.format, "vtt");
  assert.match(parsedVtt.text, /Welcome team/);
  assert.doesNotMatch(parsedVtt.text, /WEBVTT/);

  const actions = extractActionItemsFromImportedText(`
- Action: Finalize worship media pack | Owner: Sarah Mensah | Due: 2027-01-12 | Priority: High | Ministry: worship
- Follow-up with youth team owner: Kofi due 2027-01-20 ministry: young-adults
  `);
  assert.ok(actions.length >= 2);
  assert.equal(actions[0]?.suggestedDueDate, "2027-01-12");
  assert.equal(actions[0]?.priority, "high");
  assert.equal(actions[0]?.ministryKey, "worship");
  assert.match(actions[1]?.title || "", /Follow-up/i);

  console.log("vision-meeting-import.test: ok");
}

run().catch((error) => {
  console.error("vision-meeting-import.test: failed", error);
  process.exit(1);
});

