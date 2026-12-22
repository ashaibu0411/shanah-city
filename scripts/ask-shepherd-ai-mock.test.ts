import assert from "node:assert/strict";
import {
  callAskShepherdChat,
  resetAskShepherdAiFetchForTests,
  setAskShepherdAiFetchForTests,
} from "../src/lib/ask-shepherd-ai-server";

import { buildAskShepherdSystemPrompt } from "../src/lib/ask-shepherd-prompt";

for (const departmentLabel of ["Shanah Worship", "Ministry Leadership"]) {
  const prompt = buildAskShepherdSystemPrompt({ departmentLabel, memberContext: null });
  assert.match(prompt, /2027 theme is Expansion/);
  assert.match(prompt, /membership and discipleship/);
  assert.match(prompt, /church building and capacity/);
  assert.match(prompt, /finances and responsible stewardship/);
  assert.match(prompt, /community reach and impact/);
  assert.match(prompt, /including follow-ups, irrespective of selected topic/);
  assert.match(prompt, /Do not force the theme into unrelated questions/);
  assert.match(prompt, /override safeguarding, confidentiality or pastoral judgment/);
  assert.match(prompt, /Do not invent targets, budgets, approvals or internal ministry plans/);
}

async function main() {
  process.env.ASK_SHEPHERD_AI_API_KEY = "test-key";

  setAskShepherdAiFetchForTests(
    async () =>
      new Response(
        JSON.stringify({
          choices: [
            { message: { content: "General guidance — listen first, pray, schedule a private conversation." } },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
  );

  const r = await callAskShepherdChat([
    { role: "system", content: "You are a test assistant." },
    { role: "user", content: "How do I correct someone without shaming them?" },
  ]);
  assert.ok(r.ok);
  assert.match(String(r.text), /listen first/);

  resetAskShepherdAiFetchForTests();
  delete process.env.ASK_SHEPHERD_AI_API_KEY;

  console.log("ask-shepherd-ai-mock.test.ts OK");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
