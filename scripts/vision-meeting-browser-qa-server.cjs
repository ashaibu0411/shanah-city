const { assertLocalVisionQA, DATABASE } = require("./vision-meeting-browser-qa-guard.cjs");
const { createServer } = require("node:http");
const { spawn } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
assertLocalVisionQA();

const privateDir = mkdtempSync(join(tmpdir(), "shanah-vision-browser-qa-"));
let firstCalls = 0, secondCalls = 0;
const firstText = "Synthetic decision: use the blue checklist.";
const secondText = "Synthetic action: prepare twelve paper folders by January 15, 2027.";
const draft = {
  minutesMarkdown: "## Decisions\n- Use the blue checklist.\n\n## Action Items\n- Prepare twelve paper folders by January 15, 2027.",
  executiveSummary: "Synthetic meeting to prepare the welcome team.",
  ministrySummaries: [{ ministryKey: "young-adults", summary: "Prepare a welcome checklist and folders." }],
  ministries: ["young-adults"], decisions: ["Use the blue checklist."], recommendations: [],
  outstandingQuestions: [], followUpItems: ["Check folder count."],
  actionItems: [{ title: "Prepare twelve paper folders", detail: "Prepare the welcome team folders.", suggestedOwnerName: "Synthetic Associate", suggestedDueDate: "2027-01-15", ministryKey: "young-adults", priority: "medium" }],
};
const provider = createServer(async (req, res) => {
  function reply(status, value) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(value));
  }
  try {
    if (req.method !== "POST" || req.headers.authorization !== "Bearer synthetic-loopback-vision-key") return reply(403, {});
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
      total += chunk.length;
      if (total > 20_100_000) return reply(413, {});
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);
    if (req.url === "/v1/audio/transcriptions") {
      const form = await new Response(buffer, { headers: { "Content-Type": req.headers["content-type"] || "" } }).formData();
      const audio = form.get("file");
      if (!(audio instanceof File) || audio.size <= 44 || audio.size > 20_000_000 ||
          form.get("model") !== "gpt-transcribe" || form.get("response_format") !== "json") return reply(400, {});
      const bytes = Buffer.from(await audio.arrayBuffer());
      if (bytes.toString("ascii", 0, 4) !== "RIFF") return reply(400, {});
      if (bytes.readInt16LE(44) === 1234) {
        if (++firstCalls !== 1) return reply(409, {});
        return reply(200, { text: firstText });
      }
      if (bytes.readInt16LE(44) === 2345) {
        if (++secondCalls === 1) return reply(503, {});
        if (secondCalls !== 2) return reply(409, {});
        return reply(200, { text: secondText });
      }
      return reply(400, {});
    }
    if (req.url === "/v1/chat/completions") {
      const data = JSON.parse(buffer.toString("utf8"));
      if (data.response_format?.json_schema?.name !== "vision_meeting_draft" ||
          !data.messages?.some(message => message.role === "user" && message.content.includes(firstText) && message.content.includes(secondText))) return reply(400, {});
      return reply(200, { choices: [{ finish_reason: "stop", message: { content: JSON.stringify(draft) } }] });
    }
    return reply(404, {});
  } catch {
    return reply(400, {});
  }
});
let child;
provider.listen(3118, "127.0.0.1", () => {
  // Never inherit provider, Blob, payment, notification or other credentials.
  child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "3117"], {
    env: {
      PATH: process.env.PATH, HOME: process.env.HOME, CI: "true", NEXT_TELEMETRY_DISABLED: "1",
      DATABASE_URL: DATABASE, DIRECT_URL: DATABASE, DIRECT_DATABASE_URL: DATABASE,
      NODE_ENV: "development", VISION_MEETING_PRIVATE_DIR: privateDir,
      ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED: "1", ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED: "1",
      ASK_SHEPHERD_AI_API_KEY: "synthetic-loopback-vision-key",
      ASK_SHEPHERD_AI_API_URL: "http://127.0.0.1:3118/v1/chat/completions",
      ASK_SHEPHERD_AI_TRANSCRIBE_API_URL: "http://127.0.0.1:3118/v1/audio/transcriptions",
      ASK_SHEPHERD_AI_RETRIES: "0",
      ASK_SHEPHERD_AI_TRANSCRIBE_MODEL: "gpt-transcribe",
      ASK_SHEPHERD_AI_STRUCTURED_MODEL: "gpt-4o-mini",
    },
    stdio: "inherit",
  });
  child.on("exit", code => { provider.close(); rmSync(privateDir, { recursive: true, force: true }); process.exit(code ?? 0); });
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {
  if (child) child.kill(signal);
  else { provider.close(); rmSync(privateDir, { recursive: true, force: true }); process.exit(0); }
});
