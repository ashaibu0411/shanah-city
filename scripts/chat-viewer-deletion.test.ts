import assert from "node:assert/strict";
import { test } from "node:test";
import type { Prisma } from "@prisma/client";
import { getChatAttachmentApiUrl } from "../src/lib/chat-utils";
import { releaseUnusedChatAttachment } from "../src/lib/chat-attachment-cleanup";

test("existing and new attachment references resolve to the current authenticated origin", () => {
  const pathname = "/api/chat/attachment?id=chat-example";
  assert.equal(getChatAttachmentApiUrl("chat:chat-example"), pathname);
  assert.equal(getChatAttachmentApiUrl(pathname), pathname);
  assert.equal(getChatAttachmentApiUrl(`https://old-deployment.vercel.app${pathname}`), pathname);
  assert.equal(getChatAttachmentApiUrl("https://example.com/photo.jpg"), null);
});

test("release waits until no direct or group message references the picture", async () => {
  const filename = "chat/private/chat-example.png";
  let direct: { id: string } | null = { id: "direct" };
  let group: { id: string } | null = { id: "group" };
  let released = false;
  const tx = {
    $queryRaw: async (statement: TemplateStringsArray, id: string) => {
      assert.match(statement.join("?"), /FOR UPDATE/);
      assert.equal(id, "chat-example");
      return released ? [] : [{ filename }];
    },
    message: { findFirst: async () => direct },
    groupChatMessage: { findFirst: async () => group },
    chatAttachmentMeta: {
      update: async ({ data }: { data: { deletedAt: Date } }) => {
        assert.ok(data.deletedAt instanceof Date);
        released = true;
      },
    },
  } as unknown as Prisma.TransactionClient;

  assert.equal(await releaseUnusedChatAttachment(tx, "chat:chat-example"), null);
  direct = null;
  assert.equal(await releaseUnusedChatAttachment(tx, "chat:chat-example"), null);
  group = null;
  assert.deepEqual(await releaseUnusedChatAttachment(tx, "chat:chat-example"), { id: "chat-example", filename });
  assert.equal(await releaseUnusedChatAttachment(tx, "chat:chat-example"), null);
});
