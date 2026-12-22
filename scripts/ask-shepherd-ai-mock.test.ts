import assert from "node:assert/strict";
import {
  callAskShepherdChat,
  streamAskShepherdChat,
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

  // Split a multibyte character and SSE frame across transport chunks. The first
  // delta must be available while the provider is still generating the rest.
  const encoder = new TextEncoder();
  let provider!: ReadableStreamDefaultController<Uint8Array>;
  setAskShepherdAiFetchForTests(async (_url, init) => {
    assert.equal(JSON.parse(String(init?.body)).stream, true);
    return new Response(new ReadableStream<Uint8Array>({ start(controller) { provider = controller; } }), {
      headers: { "content-type": "text/event-stream" },
    });
  });
  let first!: () => void;
  const firstDelta = new Promise<void>(resolve => { first = resolve; });
  const deltas: string[] = [];
  const streamed = streamAskShepherdChat([{ role: "user", content: "Help us grow" }], delta => {
    deltas.push(delta);
    first();
  });
  const chunk = encoder.encode('data: {"choices":[{"delta":{"content":"Pray 🌱"}}]}\n\n');
  const split = chunk.indexOf(0xf0) + 2;
  provider.enqueue(chunk.slice(0, split));
  provider.enqueue(chunk.slice(split));
  await firstDelta;
  assert.deepEqual(deltas, ["Pray 🌱"]);
  provider.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":" and plan."}}]}\n\ndata: [DONE]\n\n'));
  provider.close();
  const complete = await streamed;
  assert.ok(complete.ok);
  assert.equal(complete.text, "Pray 🌱 and plan.");

  let calls = 0;
  setAskShepherdAiFetchForTests(async () => {
    calls++;
    return new Response('data: {"choices":[{"delta":{"content":"Partial"}}]}\n\n', {
      headers: { "content-type": "text/event-stream" },
    });
  });
  const interrupted = await streamAskShepherdChat([{ role: "user", content: "Hello" }], () => {});
  assert.equal(interrupted.ok, false);
  assert.equal(calls, 1, "partial responses must not retry");

  resetAskShepherdAiFetchForTests();
  delete process.env.ASK_SHEPHERD_AI_API_KEY;

  console.log("ask-shepherd-ai-mock.test.ts OK");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
