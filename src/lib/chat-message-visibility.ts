import { createHash } from "node:crypto";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";

type Conversation = { channelType: "thread" | "group"; channelId: string; userId: string };

function localDirectory(scope: Conversation) {
  const key = createHash("sha256").update(JSON.stringify([scope.userId, scope.channelType, scope.channelId])).digest("hex");
  return path.join(process.cwd(), "data", "chat-hidden-messages", key);
}

export async function hideChatMessage(scope: Conversation, messageId: string) {
  if (useDatabase()) {
    const key = { ...scope, messageId };
    await prisma.chatMessageHidden.upsert({
      where: { userId_channelType_channelId_messageId: key },
      create: key,
      update: {},
    });
    return;
  }
  if (process.env.VERCEL === "1") throw new Error("Chat database unavailable.");
  const directory = localDirectory(scope);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, Buffer.from(messageId).toString("base64url")), "");
}

export async function hiddenChatMessageIds(scope: Conversation) {
  if (useDatabase()) {
    const rows = await prisma.chatMessageHidden.findMany({ where: scope, select: { messageId: true } });
    return new Set(rows.map(({ messageId }) => messageId));
  }
  try {
    const files = await readdir(localDirectory(scope));
    return new Set(files.map((file) => Buffer.from(file, "base64url").toString()));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return new Set<string>();
    throw error;
  }
}
