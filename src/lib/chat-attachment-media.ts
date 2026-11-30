export const MAX_CHAT_UPLOAD_BYTES = 4 * 1024 * 1024;
export const CHAT_UPLOAD_ERROR = "Could not upload the attachment. Please try again.";

export class ChatAttachmentValidationError extends Error {}

export function validateChatAttachmentBytes(bytes: Buffer, declaredType: string, name: string) {
  const type = declaredType.split(";")[0]?.trim().toLowerCase();
  const at = (offset: number, value: string) => bytes.subarray(offset, offset + value.length).equals(Buffer.from(value, "latin1"));
  const imageType = at(0, "\xff\xd8\xff") ? "image/jpeg"
    : at(0, "\x89PNG\r\n\x1a\n") ? "image/png"
    : at(0, "GIF87a") || at(0, "GIF89a") ? "image/gif"
    : at(0, "RIFF") && at(8, "WEBP") ? "image/webp"
    : null;
  const audioType = at(0, "\x1a\x45\xdf\xa3") && (type === "audio/webm" || type === "video/webm" || /\.webm$/i.test(name)) ? "audio/webm"
    : at(4, "ftyp") && /^(audio\/(mp4|m4a|x-m4a)|application\/octet-stream)?$/.test(type ?? "") && /\.(m4a|mp4)$/i.test(name) ? "audio/mp4"
    : at(0, "OggS") ? "audio/ogg"
    : at(0, "RIFF") && at(8, "WAVE") ? "audio/wav"
    : bytes[0] === 255 && (bytes[1] & 0xf6) === 0xf0 && (type === "audio/aac" || /\.aac$/i.test(name)) ? "audio/aac"
    : at(0, "ID3") || (bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0 && type === "audio/mpeg") ? "audio/mpeg"
    : null;
  const contentType = imageType ?? audioType;
  if (!contentType || (type?.startsWith("image/") && imageType !== type)) {
    throw new ChatAttachmentValidationError("Choose a valid JPG, PNG, WebP, GIF or voice recording.");
  }
  if (bytes.length > 15 * 1024 * 1024) {
    throw new ChatAttachmentValidationError("Choose an attachment smaller than 15 MB.");
  }
  return contentType;
}

export function chatAttachmentExtension(file: Pick<File, "type" | "name">) {
  switch (file.type.split(";")[0]?.trim().toLowerCase()) {
    case "image/png":
      return ".png";
    case "image/webp":
      return ".webp";
    case "image/gif":
      return ".gif";
    case "image/jpeg":
      return ".jpg";
    case "audio/webm":
    case "video/webm":
      return ".webm";
    case "audio/mp4":
      return ".m4a";
    case "audio/aac":
      return ".aac";
    case "audio/mpeg":
      return ".mp3";
    case "audio/ogg":
      return ".ogg";
    case "audio/wav":
    case "audio/x-wav":
      return ".wav";
    default:
      break;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".png")) return ".png";
  if (lower.endsWith(".webp")) return ".webp";
  if (lower.endsWith(".gif")) return ".gif";
  if (lower.endsWith(".webm")) return ".webm";
  if (lower.endsWith(".m4a") || lower.endsWith(".mp4")) return ".m4a";
  if (lower.endsWith(".mp3")) return ".mp3";
  if (lower.endsWith(".ogg")) return ".ogg";
  if (lower.endsWith(".wav")) return ".wav";
  return ".jpg";
}

export function guessChatAttachmentContentType(filepath: string) {
  const ext = filepath.slice(filepath.lastIndexOf(".")).toLowerCase();
  switch (ext) {
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    case ".webm":
      return "audio/webm";
    case ".m4a":
      return "audio/mp4";
    case ".mp3":
      return "audio/mpeg";
    case ".ogg":
      return "audio/ogg";
    case ".wav":
      return "audio/wav";
    default:
      return "image/jpeg";
  }
}
