import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { validateChatAttachmentBytes } from "../src/lib/chat-attachment-media";
import { getChatAttachmentRecord, readChatAttachmentFile, saveChatAttachment } from "../src/lib/stores/chat-attachment-db";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5eUAAAAASUVORK5CYII=", "base64");

test("normalizes supported media and rejects invalid or spoofed files", () => {
  assert.equal(validateChatAttachmentBytes(png, "image/png", "android.png"), "image/png");
  assert.equal(validateChatAttachmentBytes(Buffer.from("0000ftypM4A "), "audio/mp4", "iphone.m4a"), "audio/mp4");
  assert.equal(validateChatAttachmentBytes(Buffer.from("1a45dfa3", "hex"), "audio/webm;codecs=opus", "voice.webm"), "audio/webm");
  assert.throws(() => validateChatAttachmentBytes(png, "image/jpeg", "bad.jpg"));
  assert.throws(() => validateChatAttachmentBytes(Buffer.from("<svg/>"), "image/png", "bad.png"));
  assert.throws(() => validateChatAttachmentBytes(Buffer.from("%PDF"), "application/pdf", "document.pdf"));
  assert.throws(() => validateChatAttachmentBytes(Buffer.from("0000ftypisom"), "video/mp4", "video.mp4"));
});

test("stores at a private Blob path and retrieves using persisted metadata", async (context) => {
  const uploads = new Map<string, Uint8Array>();
  const rows = new Map<string, Record<string, unknown>>();
  const originalToken = process.env.CHAT_BLOB_READ_WRITE_TOKEN;
  const runtime = globalThis as typeof globalThis & { prisma?: unknown };
  runtime.prisma = {
    chatAttachmentMeta: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        rows.set(String(data.id), data);
      },
      findUnique: async ({ where }: { where: { id: string } }) => rows.get(where.id) ?? null,
    },
  };
  process.env.CHAT_BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_teststore_test";
  context.after(() => {
    delete runtime.prisma;
    if (originalToken === undefined) delete process.env.CHAT_BLOB_READ_WRITE_TOKEN;
    else process.env.CHAT_BLOB_READ_WRITE_TOKEN = originalToken;
  });

  const blobApi = createServer(async (request, response) => {
    try {
      const url = new URL(request.url!, "http://localhost");
      const pathname = url.searchParams.get("pathname")!;
      assert.equal(request.method, "PUT");
      assert.equal(request.headers.authorization, "Bearer vercel_blob_rw_teststore_test");
      assert.equal(request.headers["x-vercel-blob-access"], "private");
      assert.match(pathname, /^chat\/private\/chat-[a-f0-9]+\.png$/);
      const bytes: Buffer[] = [];
      for await (const chunk of request) bytes.push(chunk);
      uploads.set(pathname, Buffer.concat(bytes));
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify({ pathname }));
    } catch (error) {
      response.writeHead(400);
      response.end(String(error));
    }
  });
  await new Promise<void>((resolve) => blobApi.listen(0, "127.0.0.1", resolve));
  const address = blobApi.address();
  assert.ok(address && typeof address !== "string");
  const originalApiUrl = process.env.VERCEL_BLOB_API_URL;
  process.env.VERCEL_BLOB_API_URL = `http://127.0.0.1:${address.port}`;
  context.after(() => {
    blobApi.close();
    if (originalApiUrl === undefined) delete process.env.VERCEL_BLOB_API_URL;
    else process.env.VERCEL_BLOB_API_URL = originalApiUrl;
  });

  const dispatcher = getGlobalDispatcher();
  const mockAgent = new MockAgent();
  mockAgent.disableNetConnect();
  mockAgent.enableNetConnect(`127.0.0.1:${address.port}`);
  setGlobalDispatcher(mockAgent);
  context.after(async () => {
    setGlobalDispatcher(dispatcher);
    await mockAgent.close();
  });

  const input = {
    file: new File([png], "picture.png", { type: "image/png" }),
    ownerId: "sender",
    threadId: "private-conversation",
    uploadId: "test-upload",
  };
  const saved = await saveChatAttachment(input);
  assert.deepEqual(await saveChatAttachment(input), saved);
  assert.equal(uploads.size, 1);
  const record = await getChatAttachmentRecord(saved.attachmentUrl.slice("chat:".length));
  assert.equal(record?.threadId, input.threadId);
  assert.ok(record);
  mockAgent.get("https://teststore.private.blob.vercel-storage.com").intercept({
    path: `/${record.filename}?cache=0`,
    method: "GET",
    headers: { authorization: "Bearer vercel_blob_rw_teststore_test" },
  }).reply(200, Buffer.from(uploads.get(record.filename)!), { headers: { "content-type": "image/png" } });

  const stream = await readChatAttachmentFile(record);
  assert.ok(stream);
  assert.deepEqual(Buffer.from(await new Response(stream).arrayBuffer()), png);
  mockAgent.assertNoPendingInterceptors();
});
