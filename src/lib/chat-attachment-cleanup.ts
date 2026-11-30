import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { CHAT_BLOB_PREFIX, deleteChatBlob } from "@/lib/chat-attachment-blob";
import { getChatAttachmentApiUrl } from "@/lib/chat-utils";

export async function releaseUnusedChatAttachment(tx: Prisma.TransactionClient, ref: string | null) {
  const attachmentPath = getChatAttachmentApiUrl(ref);
  if (!attachmentPath) return null;
  const id = new URLSearchParams(attachmentPath.split("?")[1]).get("id");
  if (!id) return null;

  // Sending a message locks this same row before inserting its reference.
  const [record] = await tx.$queryRaw<Array<{ filename: string }>>`
    SELECT "filename" FROM "ChatAttachmentMeta" WHERE "id" = ${id} AND "deletedAt" IS NULL FOR UPDATE
  `;
  if (!record || !record.filename.startsWith(CHAT_BLOB_PREFIX)) return null;

  const attachmentUrl = { OR: [
    { attachmentUrl: `chat:${id}` },
    { attachmentUrl: { contains: attachmentPath } },
    ...(ref ? [{ attachmentUrl: ref }] : []),
  ] };
  const direct = await tx.message.findFirst({ where: attachmentUrl, select: { id: true } });
  if (direct) return null;
  const group = await tx.groupChatMessage.findFirst({ where: attachmentUrl, select: { id: true } });
  if (group) return null;
  await tx.chatAttachmentMeta.update({ where: { id }, data: { deletedAt: new Date() } });
  return { id, filename: record.filename };
}

export async function deleteReleasedChatAttachment(released: { id: string; filename: string } | null) {
  try {
    // Retry previously released objects if a provider request failed or the instance stopped.
    const pending = await prisma.chatAttachmentMeta.findMany({
      where: { deletedAt: { not: null }, filename: { startsWith: CHAT_BLOB_PREFIX } },
      select: { id: true, filename: true },
      take: 5,
    });
    const objects = new Map(pending.map((object) => [object.id, object]));
    if (released) objects.set(released.id, released);
    await Promise.all(Array.from(objects.values(), async ({ id, filename }) => {
      await deleteChatBlob(filename);
      await prisma.chatAttachmentMeta.updateMany({
        where: { id, filename, deletedAt: { not: null } },
        data: { filename: "" },
      });
    }));
  } catch {
    console.error("Could not remove a released chat Blob object.");
  }
}
