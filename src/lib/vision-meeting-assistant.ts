import { safeVisionString } from "@/lib/vision-center-access-server";

function sentenceChunks(input: string) {
  return input
    .split(/(?<=[.!?])\s+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function extractBullets(lines: string[], limit: number) {
  const bullets: string[] = [];
  for (const line of lines) {
    if (bullets.length >= limit) break;
    if (line.length < 20) continue;
    bullets.push(line.replace(/\s+/g, " ").trim());
  }
  return bullets;
}

export function generateMinutesDraft(input: {
  title: string;
  meetingOn: string;
  transcript: string;
  existingMinutes?: string;
}) {
  const transcript = safeVisionString(input.transcript, 120000);
  const lines = sentenceChunks(transcript);
  const keyPoints = extractBullets(lines, 8);
  const decisions = extractBullets(
    lines.filter((line) => /(decide|decision|approve|agreed|agree|resolved)/i.test(line)),
    4,
  );
  const actions = extractBullets(
    lines.filter((line) => /(action|next step|owner|deadline|due|follow up)/i.test(line)),
    6,
  );

  const header = [
    `Meeting: ${safeVisionString(input.title, 180) || "Leadership meeting"}`,
    `Date: ${safeVisionString(input.meetingOn, 10)}`,
    "Status: Draft minutes (requires authorized approval before publishing action steps)",
  ];

  const sections = [
    "## Summary",
    ...(keyPoints.length ? keyPoints.map((line) => `- ${line}`) : ["- Add summary points after transcript review."]),
    "",
    "## Decisions (Draft)",
    ...(decisions.length ? decisions.map((line) => `- ${line}`) : ["- No decisions extracted automatically."]),
    "",
    "## Action Ideas (Draft)",
    ...(actions.length ? actions.map((line) => `- ${line}`) : ["- No action ideas extracted automatically."]),
    "",
    "## Human Review Checklist",
    "- Verify participant consent is documented.",
    "- Correct any AI/transcript misinterpretations.",
    "- Confirm owners and due dates explicitly.",
    "- Approve before releasing actions to ministry workspaces.",
  ];

  const combined = `${header.join("\n")}\n\n${sections.join("\n")}`;
  const existing = safeVisionString(input.existingMinutes ?? "", 60000);
  return existing ? `${existing}\n\n---\n\n${combined}` : combined;
}
