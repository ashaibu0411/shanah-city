"use client";

import {
  CHAT_UPLOAD_ERROR,
  MAX_CHAT_UPLOAD_BYTES,
} from "@/lib/chat-attachment-media";
import { getChatAttachmentApiUrl } from "@/lib/chat-utils";

const imageExtension = /\.(jpe?g|png|webp|gif|heic|heif|avif)$/i;
const passThroughImage = /^(image\/(jpeg|png|webp|gif))$/i;

export async function prepareChatAttachment(file: File) {
  const isImage = file.type.startsWith("image/") || imageExtension.test(file.name);
  const supportedType = passThroughImage.test(file.type);
  if (!isImage || (supportedType && file.size <= 1024 * 1024)) return file;
  if (file.type === "image/gif" || /\.gif$/i.test(file.name)) return file;

  const isHeic = /\.hei[cf]$/i.test(file.name) || /^image\/hei[cf]$/i.test(file.type);
  let url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch (error) {
      if (!isHeic) throw error;
      const { heicTo } = await import("heic-to/csp");
      const jpeg = await heicTo({ blob: file, type: "image/jpeg", quality: 0.9 });
      URL.revokeObjectURL(url);
      url = URL.createObjectURL(jpeg);
      image.src = url;
      await image.decode();
    }
    const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image conversion unavailable.");
    const type = file.type === "image/png" || file.type === "image/webp" ? "image/webp" : "image/jpeg";
    context.fillStyle = "white";
    if (type === "image/jpeg") context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.82));
    if (!blob || blob.size === 0) throw new Error("Image conversion failed.");
    const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.${ext}`, { type: blob.type });
  } catch {
    if (supportedType && file.size <= MAX_CHAT_UPLOAD_BYTES) return file;
    throw new Error("Could not read this photo. Try sharing it as a JPG or PNG.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function uploadChatAttachment(file: File, scope: { groupId?: string; threadId?: string }) {
  const prepared = await prepareChatAttachment(file);
  if (!prepared.size || prepared.size > MAX_CHAT_UPLOAD_BYTES) {
    throw new Error("Choose an attachment smaller than 4 MB.");
  }

  const formData = new FormData();
  formData.append("file", prepared);
  if (scope.groupId) formData.append("groupId", scope.groupId);
  if (scope.threadId) formData.append("threadId", scope.threadId);

  const uploadId = crypto.randomUUID();

  // Retry one temporary failure while keeping the same file and conversation.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch("/api/chat/attachment", {
      method: "POST",
      body: formData,
      headers: { "X-Chat-Upload-Id": uploadId },
      credentials: "include",
      signal: AbortSignal.timeout(30_000),
    }).catch(() => null);
    if (!response || response.status >= 500) {
      if (attempt === 0) continue;
      throw new Error(CHAT_UPLOAD_ERROR);
    }
    if (!response.ok) {
      const messages: Record<number, string> = {
        400: "Choose a valid JPG, PNG, WebP, GIF or voice recording.",
        401: "Sign in again to upload an attachment.",
        403: "You do not have access to this conversation.",
        404: "This conversation is unavailable.",
        413: "Choose an attachment smaller than 4 MB.",
      };
      throw new Error(messages[response.status] ?? CHAT_UPLOAD_ERROR);
    }

    const data = await response.json().catch(() => null);
    const previewUrl = typeof data?.attachmentUrl === "string" ? getChatAttachmentApiUrl(data.attachmentUrl) : null;
    if (!previewUrl) throw new Error(CHAT_UPLOAD_ERROR);
    return {
      attachmentUrl: data.attachmentUrl as string,
      attachmentType: data.attachmentType as string,
      attachmentName: data.attachmentName as string,
      previewUrl,
    };
  }

  throw new Error(CHAT_UPLOAD_ERROR);
}
